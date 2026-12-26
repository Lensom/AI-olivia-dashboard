import { describe, expect, it } from "vitest";
import { byDecade, filterTop, matchTop, type TopFilm } from "@/features/cinema/top250";
import { blankTitle, type CinemaTitle } from "@/features/cinema/types";

const film = (rank: number, over: Partial<TopFilm> = {}): TopFilm => ({
  rank,
  imdb_id: `tt${rank}`,
  title: `Фільм ${rank}`,
  original_title: "",
  english_title: `Film ${rank}`,
  year: 1990 + rank,
  imdb_rating: 9,
  imdb_votes: null,
  tmdb_id: 100 + rank,
  poster: "",
  overview: "",
  animation: false,
  ...over,
});
const mine = (over: Partial<CinemaTitle>): CinemaTitle => ({ ...blankTitle("film", "x"), ...over });

describe("matchTop", () => {
  it("finds a film by its IMDb id or its TMDB film id", () => {
    const got = matchTop([film(1), film(2), film(3)], [mine({ id: "a", imdb_id: "tt1" }), mine({ id: "b", tmdb_id: 102, tmdb_media: "movie" })]);
    expect(got.map((e) => e.mine?.id ?? null)).toEqual(["a", "b", null]);
  });

  it("does not take a series with the same TMDB number for the film", () => {
    expect(matchTop([film(1)], [mine({ kind: "tv", tmdb_id: 101, tmdb_media: "tv" })])[0].mine).toBeNull();
  });

  it("finds an unlinked title by name in either language, a year apart at most", () => {
    expect(matchTop([film(1)], [mine({ title: "film 1", year: 1992 })])[0].mine).not.toBeNull();
    expect(matchTop([film(1)], [mine({ title: "Фільм 1", year: 1991 })])[0].mine).not.toBeNull();
    expect(matchTop([film(1)], [mine({ title: "Film 1", year: 2015 })])[0].mine).toBeNull();
    expect(matchTop([film(1)], [mine({ title: "Film 1", year: null })])[0].mine).toBeNull();
  });

  it("takes the watched copy of a film you have twice", () => {
    const items = [mine({ id: "seen", tmdb_id: 101, tmdb_media: "movie" }), mine({ id: "plan", imdb_id: "tt1", status: "planned" })];
    expect(matchTop([film(1)], items)[0].mine?.id).toBe("seen");
  });
});

describe("filters and progress", () => {
  const entries = matchTop(
    [film(1, { year: 1994 }), film(2, { year: 1972 }), film(3, { year: 1999 })],
    [mine({ imdb_id: "tt1", score: 7 }), mine({ imdb_id: "tt3", status: "planned" })],
  );
  const ranks = (list: typeof entries) => list.map((e) => e.film.rank);

  it("counts a planned film as not watched", () => {
    expect(ranks(filterTop(entries, { q: "", show: "unseen", decade: "" }, "rank"))).toEqual([2, 3]);
    expect(ranks(filterTop(entries, { q: "", show: "planned", decade: "" }, "rank"))).toEqual([3]);
  });

  it("filters by decade and search together, and sorts without losing the chart's order in ties", () => {
    expect(ranks(filterTop(entries, { q: "film", show: "all", decade: "1990" }, "newest"))).toEqual([3, 1]);
    expect(ranks(filterTop(entries, { q: "", show: "all", decade: "" }, "score"))).toEqual([1, 2, 3]);
  });

  it("adds up each decade", () => {
    expect(byDecade(entries)).toEqual([
      { decade: 1970, seen: 0, total: 1 },
      { decade: 1990, seen: 1, total: 2 },
    ]);
  });
});
