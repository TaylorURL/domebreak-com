import {SHOTS_VERSION} from "../../constants/shots/ShotConstants.js";

/** The address of a picture in public/shots, by its name without the version and ending. */
export const shotUrl = (name) => `/shots/${name}.${SHOTS_VERSION}.webp`;
