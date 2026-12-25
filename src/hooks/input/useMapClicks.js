// What a click on the map does: carry out the armed order, pick a target, select, or open a menu.
import {isActive, UNITS} from "../../models/worlds/World.js";
import {toGid3} from "../../constants/countries/ISO3Constants.js";
import {CITY_LAYERS} from "../../constants/maps/MapLayerConstants.js";

export function useMapClicks({
    w,
    api,
    mySlot,
    mapRef,
    view,
    flash,
    labelOf,
    onLand,
    placeError,
    setMenu,
    openCityMenu,
}) {
    const {
        placing,
        setPlacing,
        moving,
        setMoving,
        following,
        setFollowing,
        selUnit,
        setSelUnit,
        setSelCity,
        attackMode,
        setAttackMode,
        disembarkId,
        setDisembarkId,
        hover,
        setCountryPopupSlot,
    } = view;

    const onMapClick = (e) => {
        if (disembarkId) {
            const r = api.disembark(disembarkId, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else {
                setDisembarkId(null);
                flash(`Landed ${r.landed} ashore.`, "info");
            }
            return;
        }
        if (moving) {
            const mu = w.units.find((u) => u.id === moving);
            if (mu && UNITS[mu.type].navalSpeed) {
                // ships: sail to any open-ocean waypoint, no territory limit
                if (onLand(e)) return flash("Ships can't sail onto land.");
                const r = api.setSail(moving, e.lngLat.lng, e.lngLat.lat);
                if (r.error) flash(r.error);
                else {
                    setMoving(null);
                    flash("Under way.", "info");
                }
                return;
            }
            if (mu && UNITS[mu.type].landSpeed) {
                // ground forces: march to any land waypoint, no territory limit
                if (!onLand(e)) return flash("Ground forces can't march into the sea.");
                const r = api.march(moving, e.lngLat.lng, e.lngLat.lat);
                if (r.error) flash(r.error);
                else {
                    setMoving(null);
                    flash("On the march.", "info");
                }
                return;
            }
            const bad = mu?.type && placeError(mu.type, e);
            if (bad) return flash(bad);
            const r = api.move(moving, e.lngLat.lng, e.lngLat.lat, true);
            if (r.error) flash(r.error);
            else setMoving(null);
            return;
        }
        if (placing) {
            const bad = placeError(placing, e);
            if (bad) return flash(bad);
            const r = api.buyPlace(placing, e.lngLat.lng, e.lngLat.lat, true);
            if (r.error) {
                flash(r.error);
                return;
            } // keep placing on a bad spot so they can retry
            flash(`${labelOf(placing, mySlot)} added to the production queue.`, "info");
            if (!e.originalEvent?.shiftKey) setPlacing(null); // close after one unless Shift is held to place more
            return;
        }
        const feat = cityFeatAt(e);
        if (feat) return onCityClick(feat.properties.id);
        // A follow order needs a ship target, not empty water — clear the arming.
        if (following) {
            setFollowing(null);
            flash("Follow cancelled. Click one of your ships.", "info");
            return;
        }
        setSelUnit(null);
        setSelCity(null);
        setAttackMode(false);
        setMenu(null);
    };
    // Finds the clicked city here, not with interactiveLayerIds, which would run a hit test
    // on every pointer move during a pan.
    const cityFeatAt = (e) => mapRef.current?.queryRenderedFeatures?.(e.point, {layers: CITY_LAYERS})?.[0];
    const onCityClick = (id) => {
        const c = w.cities.find((x) => x.id === id);
        if (!c) return;
        // Neutral countries are passive scenery — not interactable (no select, target, or capture).
        if (!isActive(w, c.slot)) return;
        if (attackMode && selUnit && c.slot !== mySlot) {
            const r = api.commandAttack(selUnit, c.id);
            if (r.error) flash(r.error);
            else setAttackMode(false);
            return;
        }
        setSelCity(id);
        setSelUnit(null);
    };
    const onCtx = (e) => {
        if (e.originalEvent?.target?.closest?.(".db-unit")) return; // unit markers run their own menu
        // Right-click cancels any active targeting mode (place / move / attack / land) first.
        if (disembarkId) {
            setDisembarkId(null);
            return;
        }
        if (placing) {
            setPlacing(null);
            return;
        }
        if (moving) {
            setMoving(null);
            return;
        }
        if (following) {
            setFollowing(null);
            return;
        }
        if (attackMode) {
            setAttackMode(false);
            return;
        }
        const feat = cityFeatAt(e);
        if (feat) return openCityMenu(feat.properties.id, e.originalEvent);
        // Zoomed out enough that the whole-country plaque is up: right-clicking
        // the country opens its dossier (declare war / manage alliance / etc.).
        if (hover?.kind === "country") {
            const country = w.nations.find((n) => toGid3(n.iso) === hover.gid);
            if (country) {
                setCountryPopupSlot(country.slot);
                return;
            }
        }
        // Selected friendly ship + right-click on open water = sail there directly.
        const sel = w.units.find((u) => u.id === selUnit);
        if (sel && sel.slot === mySlot && UNITS[sel.type].navalSpeed && !onLand(e)) {
            const r = api.setSail(sel.id, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else flash("Under way.", "info");
            return;
        }
        // Selected friendly ground unit + right-click on land = march there directly.
        if (sel && sel.slot === mySlot && UNITS[sel.type].landSpeed && onLand(e)) {
            const r = api.march(sel.id, e.lngLat.lng, e.lngLat.lat);
            if (r.error) flash(r.error);
            else flash("On the march.", "info");
            return;
        }
        setMenu(null);
    };
    const onUnitClick = (u, ev) => {
        ev?.stopPropagation?.();
        // Follow pick: the armed ship keeps station on the clicked friendly ship.
        if (following) {
            if (u.id === following) return flash("A ship can't follow itself.");
            if (u.slot !== mySlot || !UNITS[u.type].navalSpeed) return flash("Pick one of your ships to follow.");
            const r = api.setFollow(following, u.id);
            if (r.error) flash(r.error);
            else flash(`Keeping station on ${labelOf(u.type, u.slot)}.`, "info");
            setFollowing(null);
            return;
        }
        // Command Attack target pick: the armed unit engages the clicked enemy.
        // The player's own unit is not a target, so the click falls through.
        if (attackMode && selUnit) {
            if (u.slot === mySlot) return;
            const r = api.commandAttack(selUnit, u.id);
            if (r.error) flash(r.error);
            else setAttackMode(false);
            return;
        }
        if (u.slot === mySlot) setSelUnit(u.id);
    };

    return {onMapClick, onCtx, onUnitClick};
}
