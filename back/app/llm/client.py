"""Gemini client: retries for transient errors, validated structured output, and a model fallback
chain — when a model can't be reached (retired, no access, quota spent, overloaded) the next one
in the list answers instead."""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, TypeVar

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)
R = TypeVar("R")

logger = logging.getLogger(__name__)

# First model is tried first; override with GEMINI_MODEL / GEMINI_FALLBACK_MODELS in .env.
DEFAULT_MODEL = "gemini-3.1-flash-lite"
DEFAULT_FALLBACK_MODELS = ("gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-flash-lite-latest")
# A request that hangs (it happens: no answer and no error) would otherwise keep the page waiting for ever.
CALL_TIMEOUT_S = 60.0
MAX_RETRY_DELAY_S = 60.0  # longer server-requested waits fail fast instead

# Transient API failures worth retrying on the same model.
_RETRYABLE_CODES = {408, 429, 500, 502, 503, 504}
# Failures where another model may still work: unknown/retired model, no access, quota, outage.
_FALLBACK_CODES = {400, 403, 404, 408, 429, 500, 502, 503, 504}


class StructuredOutputError(Exception):
    """Model kept returning output that does not satisfy the schema."""

    def __init__(self, attempts: int, errors: list[str]) -> None:
        self.attempts = attempts
        self.errors = errors
        super().__init__(f"invalid structured output after {attempts} attempt(s): " + "; ".join(errors))


class AllModelsFailedError(Exception):
    """Every model in the chain failed; `failures` is (model, reason) per model tried."""

    def __init__(self, failures: list[tuple[str, str]]) -> None:
        self.failures = failures
        super().__init__("all models failed: " + "; ".join(f"{m}: {r}" for m, r in failures))


@dataclass
class UsageStats:
    calls: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0
    thinking_tokens: int = 0  # billed as output
    total_tokens: int = 0
    api_seconds: float = 0.0  # time spent waiting for Gemini (successful calls)
    repairs: int = 0  # structured() repair retries sent
    rate_limited: int = 0  # 429 responses that were retried
    wait_seconds: float = 0.0  # time slept before retries
    fallbacks: int = 0  # times a later model in the chain was used
    by_model: dict[str, int] = field(default_factory=dict)  # successful calls per model

    def add(self, model: str, usage: types.GenerateContentResponseUsageMetadata | None, seconds: float = 0.0) -> None:
        self.api_seconds += seconds
        self.by_model[model] = self.by_model.get(model, 0) + 1
        if usage is None:
            return
        self.calls += 1
        self.prompt_tokens += usage.prompt_token_count or 0
        self.completion_tokens += usage.candidates_token_count or 0
        self.thinking_tokens += usage.thoughts_token_count or 0
        self.total_tokens += usage.total_token_count or 0

    def summary(self) -> str:
        return (
            f"calls={self.calls} prompt={self.prompt_tokens} completion={self.completion_tokens} "
            + (f"thinking={self.thinking_tokens} " if self.thinking_tokens else "")
            + f"total={self.total_tokens} api_time={self.api_seconds:.1f}s"
            + (f" retry_wait={self.wait_seconds:.0f}s" if self.wait_seconds else "")
            + (f" fallbacks={self.fallbacks}" if self.fallbacks else "")
        )


@dataclass
class StructuredResult[M: BaseModel]:
    value: M
    model: str  # the model that produced it


@dataclass
class TextResult:
    value: str
    model: str  # the model that produced it


@dataclass
class ChatMessage:
    role: str  # "user" | "assistant"
    content: str


@dataclass
class Tool:
    """A function the model may call during a chat to get data it doesn't have."""

    name: str
    description: str
    parameters: dict[str, Any]  # JSON schema of the arguments
    run: Callable[[dict[str, Any]], Awaitable[dict[str, Any]]]


MAX_TOOL_CALLS_PER_ROUND = 4


class LLMClient:
    """Thin wrapper around the Gemini client."""

    def __init__(
        self,
        api_key: str,
        models: list[str] | None = None,
        max_retries: int = 3,
        retry_base_delay: float = 1.0,
        max_repair_attempts: int = 1,
    ) -> None:
        if not api_key:
            raise ValueError("GEMINI_API_KEY is not set in back/.env")
        chain = [m.strip() for m in (models or [DEFAULT_MODEL, *DEFAULT_FALLBACK_MODELS]) if m and m.strip()]
        self.models = list(dict.fromkeys(chain))  # keep order, drop duplicates
        self.max_retries = max_retries
        self.retry_base_delay = retry_base_delay
        self.max_repair_attempts = max_repair_attempts
        self.usage = UsageStats()
        self._client = genai.Client(api_key=api_key)

    async def generate(self, prompt: str) -> str:
        """Return the full reply as plain text."""
        response, _ = await self._with_fallback(lambda model: self._generate_content(model, prompt))
        return response.text or ""

    async def chat(
        self,
        messages: list[ChatMessage],
        system_instruction: str | None = None,
        tools: list[Tool] | None = None,
        max_tool_rounds: int = 3,
    ) -> TextResult:
        """Continue a conversation: the reply to its last message, as plain text.

        With tools, the model may ask for data first: each round runs what it asked for and sends the results back.
        After `max_tool_rounds` rounds it must answer with what it has."""
        history = [
            types.Content(role="model" if m.role == "assistant" else "user", parts=[types.Part(text=m.content)])
            for m in messages
        ]
        by_name = {t.name: t for t in tools or []}
        declared = (
            [types.Tool(function_declarations=[
                types.FunctionDeclaration(name=t.name, description=t.description, parameters_json_schema=t.parameters)
                for t in by_name.values()
            ])]
            if by_name
            else None
        )

        def config(final: bool) -> types.GenerateContentConfig:
            if not declared:
                return types.GenerateContentConfig(system_instruction=system_instruction)
            return types.GenerateContentConfig(
                system_instruction=system_instruction,
                tools=declared,
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),  # we run them, below
                tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(mode="NONE")) if final else None,
            )

        async def attempt_with(model: str) -> str:
            contents = list(history)
            for round_ in range(max_tool_rounds + 1):
                final = round_ == max_tool_rounds
                response = await self._generate_content(model, contents, config=config(final))
                calls = (response.function_calls or []) if declared and not final else []
                if not calls:
                    text = "".join(p.text for p in _parts(response) if p.text and not p.thought)
                    if not text.strip():  # blocked or empty: another model may still answer
                        raise StructuredOutputError(1, ["empty response"])
                    return text.strip()
                contents.append(response.candidates[0].content)  # as sent: it may carry the model's thought signature
                answers = []
                for i, call in enumerate(calls):
                    answers.append(types.Part.from_function_response(name=call.name or "", response=await _run_tool(by_name, call, i)))
                contents.append(types.Content(role="user", parts=answers))
            raise RuntimeError("tool loop exited unexpectedly")

        value, model = await self._with_fallback(attempt_with)
        return TextResult(value=value, model=model)

    async def structured(
        self,
        prompt: str,
        schema: type[T],
        *,
        context: dict[str, Any] | None = None,
        system_instruction: str | None = None,
    ) -> StructuredResult[T]:
        """Return a validated Pydantic model and the model name that produced it.

        Two layers:
        - response_schema makes Gemini emit JSON of the right *shape*;
        - schema.model_validate_json(..., context=...) checks what the API schema cannot express.

        On validation failure the errors are sent back to the model once ("repair" retry) instead of
        re-asking the identical prompt. If a model still fails, the next model in the chain tries.
        """
        config = types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            system_instruction=system_instruction,
        )

        async def attempt_with(model: str) -> T:
            attempt_prompt = prompt
            attempts = 1 + self.max_repair_attempts
            problems: list[str] = []
            for attempt in range(1, attempts + 1):
                response = await self._generate_content(model, attempt_prompt, config=config)
                try:
                    return self._parse_structured(response, schema, context)
                except ValidationError as exc:
                    problems = _format_validation_errors(exc)
                except ValueError as exc:
                    problems = [str(exc)]
                logger.warning("Structured output from %s rejected (attempt %d/%d): %s", model, attempt, attempts, "; ".join(problems))
                attempt_prompt = _repair_prompt(prompt, response.text or "", problems)
                if attempt < attempts:
                    self.usage.repairs += 1
            raise StructuredOutputError(attempts, problems)

        value, model = await self._with_fallback(attempt_with)
        return StructuredResult(value=value, model=model)

    async def _with_fallback(self, run: Callable[[str], Awaitable[R]]) -> tuple[R, str]:
        failures: list[tuple[str, str]] = []
        for index, model in enumerate(self.models):
            try:
                result = await run(model)
            except errors.APIError as exc:
                if exc.code not in _FALLBACK_CODES:
                    raise
                failures.append((model, f"{exc.code} {exc.status or ''}".strip()))
            except StructuredOutputError as exc:
                failures.append((model, str(exc)))
            except TimeoutError:
                failures.append((model, "timed out"))
            else:
                if index:
                    self.usage.fallbacks += 1
                    logger.warning("Gemini answered with fallback model %s after: %s", model, failures)
                return result, model
            logger.warning("Gemini model %s failed (%s), trying the next one", model, failures[-1][1])
        raise AllModelsFailedError(failures)

    async def _generate_content(
        self,
        model: str,
        prompt: str | list[types.Content],
        config: types.GenerateContentConfig | None = None,
    ) -> types.GenerateContentResponse:
        async def call() -> types.GenerateContentResponse:
            started = time.perf_counter()
            async with asyncio.timeout(CALL_TIMEOUT_S):
                response = await self._client.aio.models.generate_content(model=model, contents=prompt, config=config)
            self.usage.add(model, response.usage_metadata, time.perf_counter() - started)
            return response

        return await self._with_retries(call)

    async def _with_retries(self, call: Callable[[], Awaitable[R]]) -> R:
        last_error: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                return await call()
            except errors.APIError as exc:
                last_error = exc
                if exc.code not in _RETRYABLE_CODES or attempt + 1 >= self.max_retries:
                    raise
                # 429 says how long to wait; 1-2 s backoff would just burn the retries.
                delay = _server_retry_delay(exc) or self.retry_base_delay * (2**attempt)
                if delay > MAX_RETRY_DELAY_S:
                    raise  # e.g. a daily quota: waiting won't help, let the next model try
                if exc.code == 429:
                    self.usage.rate_limited += 1
                self.usage.wait_seconds += delay
                logger.warning("Gemini %s %s, retrying in %.0f s (attempt %d/%d)", exc.code, exc.status, delay, attempt + 2, self.max_retries)
                await asyncio.sleep(delay)
        raise RuntimeError("retry loop exited unexpectedly") from last_error

    @staticmethod
    def _parse_structured(response: types.GenerateContentResponse, schema: type[T], context: dict[str, Any] | None) -> T:
        # Truncated JSON may still parse into something plausible; reject it explicitly.
        candidate = response.candidates[0] if response.candidates else None
        if candidate is not None and candidate.finish_reason == types.FinishReason.MAX_TOKENS:
            raise ValueError("response truncated (MAX_TOKENS)")
        if not response.text:
            reason = candidate.finish_reason if candidate else "no candidates"
            raise ValueError(f"empty response (finish_reason={reason})")
        # Always validate the raw text ourselves: response.parsed skips our context validators.
        return schema.model_validate_json(response.text, context=context)


def _parts(response: types.GenerateContentResponse) -> list[types.Part]:
    candidate = response.candidates[0] if response.candidates else None
    return list(candidate.content.parts or []) if candidate and candidate.content else []


async def _run_tool(by_name: dict[str, Tool], call: types.FunctionCall, index: int) -> dict[str, Any]:
    """Every call gets an answer, even a refusal: the model expects one per call."""
    if index >= MAX_TOOL_CALLS_PER_ROUND:
        return {"error": f"Too many calls at once: at most {MAX_TOOL_CALLS_PER_ROUND}. Answer with what you have."}
    tool = by_name.get(call.name or "")
    if tool is None:
        return {"error": f"There is no tool called {call.name!r}."}
    try:
        return await tool.run(dict(call.args or {}))
    except Exception:  # a failing data source mustn't end the conversation
        logger.exception("Chat tool %s failed", call.name)
        return {"error": "The data couldn't be loaded right now."}


def _server_retry_delay(exc: errors.APIError) -> float | None:
    """Seconds from google.rpc.RetryInfo ("retryDelay": "21s"), if the server sent one."""
    details = exc.details.get("error", {}).get("details", []) if isinstance(exc.details, dict) else []
    for item in details:
        if isinstance(item, dict) and item.get("@type", "").endswith("RetryInfo"):
            match = re.fullmatch(r"(\d+(?:\.\d+)?)s", str(item.get("retryDelay", "")))
            if match:
                return float(match.group(1)) + 1.0  # small margin past the quota window
    return None


def _format_validation_errors(exc: ValidationError) -> list[str]:
    return [f"{'.'.join(str(p) for p in err['loc']) or '<root>'}: {err['msg']}" for err in exc.errors(include_url=False)]


def _repair_prompt(original: str, bad_output: str, problems: list[str]) -> str:
    issues = "\n".join(f"- {p}" for p in problems)
    return f"""{original}

## Your previous answer was rejected by validation
Previous answer:
{bad_output or "(empty)"}

Problems:
{issues}

Return a corrected answer that fixes every problem and still follows all rules above."""
