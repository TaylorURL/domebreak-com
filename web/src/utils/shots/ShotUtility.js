import {SHOTS_VERSION} from "../../constants/shots/ShotConstants.js";

/** The address of a picture in public/shots, by its file name without the ending. */
export const shotUrl = (name) => `/shots/${name}.webp?v=${SHOTS_VERSION}`;
