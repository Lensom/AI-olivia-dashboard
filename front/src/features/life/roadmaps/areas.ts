/**
 * Areas of life the roadmaps' items belong to: the tags of the year plan, and what the calendar counts a day's items
 * by. A roadmap of one area (AI learning, Fullstack, Sport, Cooking, Romanian) names it once in its `area` instead of on every item.
 */

import type { BoardTag } from "@/features/shared/roadmap-board";

export const AREAS: Record<string, BoardTag> = {
  nl: { label: "Нідерланди", tag: "bg-orange-50 text-orange-800" },
  learn: { label: "Навчання", tag: "bg-indigo-50 text-indigo-800" },
  health: { label: "Здоровʼя", tag: "bg-red-50 text-red-800" },
  sport: { label: "Спорт", tag: "bg-green-50 text-green-800" },
  life: { label: "Життя", tag: "bg-gray-100 text-gray-700" },
  cook: { label: "Готування", tag: "bg-yellow-50 text-yellow-800" },
  ro: { label: "Румунська", tag: "bg-teal-50 text-teal-800" },
  love: { label: "Олівер та Настя", tag: "bg-pink-50 text-pink-800" },
  dog: { label: "Олівер", tag: "bg-lime-50 text-lime-800" },
  mind: { label: "Ментал", tag: "bg-violet-50 text-violet-800" },
  dev: { label: "Розвиток", tag: "bg-sky-50 text-sky-800" },
  travel: { label: "Подорожі", tag: "bg-cyan-50 text-cyan-800" },
  money: { label: "Фінанси", tag: "bg-amber-50 text-amber-800" },
  buy: { label: "Покупки", tag: "bg-slate-100 text-slate-700" },
  car: { label: "Машина", tag: "bg-purple-50 text-purple-800" },
  review: { label: "Ревізія", tag: "bg-stone-200 text-stone-800" },
};
