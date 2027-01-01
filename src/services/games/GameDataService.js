let _data = null;

// `cityRegion` uses the same provinces the map colors by, so the map always matches who owns
// the land. If it fails to load, cities are grouped by state name instead.
export async function loadGameData() {
    if (_data) return _data;
    const [cities, countries, cityRegion] = await Promise.all([
        fetch("/data/cities.json").then((r) => r.json()),
        fetch("/data/countries.json").then((r) => r.json()),
        fetch("/assets/city-region.json")
            .then((r) => r.json())
            .catch(() => null),
    ]);
    const data = {cities, countries, cityRegion};
    // Without the provinces nothing is kept, so the next call tries again.
    if (cityRegion) _data = data;
    return data;
}
