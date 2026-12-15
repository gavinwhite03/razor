import { createContext, useContext } from "react";
import { palettes, type Palette } from "./theme";

/** The active colour palette for the player (light or dark), provided by RazorPlayer. */
export const ColorContext = createContext<Palette>(palettes.dark);
export const useColors = () => useContext(ColorContext);
