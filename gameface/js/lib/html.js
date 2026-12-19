// Preact + htm, loaded from the vendored copies so the site has no build step.
import { h, render, Fragment, createContext, createRef } from '../../vendor/preact.js';
import {
  useState, useEffect, useRef, useMemo, useCallback, useContext, useReducer, useLayoutEffect
} from '../../vendor/hooks.js';
import htm from '../../vendor/htm.js';

export const html = htm.bind(h);
export {
  h, render, Fragment, createContext, createRef,
  useState, useEffect, useRef, useMemo, useCallback, useContext, useReducer, useLayoutEffect
};
