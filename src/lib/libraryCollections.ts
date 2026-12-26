import { fetchCatalogFile } from "./catalogSource";

export interface CatalogGenre {
	id: string;
	origin: string;
	label: string;
	subforms: string[];
	bookIds: string[];
}

export interface CatalogCompilation {
	id: string;
	title: string;
	origin: string;
	image: string | null;
	bookIds: string[];
}

let genresCache: CatalogGenre[] | null = null;
let genresPromise: Promise<CatalogGenre[]> | null = null;
let compilationsCache: CatalogCompilation[] | null = null;
let compilationsPromise: Promise<CatalogCompilation[]> | null = null;

/** Tải danh sách 29 thể loại sách EWA (`genres.json`), cache RAM cả phiên. */
export async function fetchCatalogGenres(): Promise<CatalogGenre[]> {
	if (genresCache) return genresCache;
	if (genresPromise) return genresPromise;
	genresPromise = (async () => {
		const file = await fetchCatalogFile("genres.json");
		if (!file) return [];
		try {
			const raw: unknown = await file.response.json();
			if (!Array.isArray(raw)) return [];
			const genres = raw.filter(
				(item): item is CatalogGenre =>
					Boolean(item) &&
					typeof item === "object" &&
					typeof (item as CatalogGenre).id === "string" &&
					typeof (item as CatalogGenre).label === "string" &&
					Array.isArray((item as CatalogGenre).bookIds),
			);
			genresCache = genres;
			return genres;
		} catch (error) {
			console.warn("Không đọc được danh sách thể loại:", error);
			return [];
		}
	})().finally(() => {
		genresPromise = null;
	});
	return genresPromise;
}

/** Tải tuyển tập sách EWA (`compilations.json`), cache RAM cả phiên. */
export async function fetchCatalogCompilations(): Promise<CatalogCompilation[]> {
	if (compilationsCache) return compilationsCache;
	if (compilationsPromise) return compilationsPromise;
	compilationsPromise = (async () => {
		const file = await fetchCatalogFile("compilations.json");
		if (!file) return [];
		try {
			const raw: unknown = await file.response.json();
			if (!Array.isArray(raw)) return [];
			const compilations = raw.filter(
				(item): item is CatalogCompilation =>
					Boolean(item) &&
					typeof item === "object" &&
					typeof (item as CatalogCompilation).id === "string" &&
					typeof (item as CatalogCompilation).title === "string" &&
					Array.isArray((item as CatalogCompilation).bookIds),
			);
			compilationsCache = compilations;
			return compilations;
		} catch (error) {
			console.warn("Không đọc được danh sách tuyển tập:", error);
			return [];
		}
	})().finally(() => {
		compilationsPromise = null;
	});
	return compilationsPromise;
}
