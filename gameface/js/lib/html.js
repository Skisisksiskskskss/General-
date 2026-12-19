// Preact + htm, loaded from the vendored copies so the site has no build step.
import { h, render, Fragment, createContext, createRef } from '../../vendor/preact.mjs';
import {
  useState, useEffect, useRef, useMemo, useCallback, useContext, useReducer, useLayoutEffect
} from '../../vendor/hooks.mjs';
import htm from '../../vendor/htm.mjs';

export const html = htm.bind(h);
export {
  h, render, Fragment, createContext, createRef,
  useState, useEffect, useRef, useMemo, useCallback, useContext, useReducer, useLayoutEffect
};
