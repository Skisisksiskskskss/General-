import { html, render } from './lib/html.js';
import { App } from './app.js';
import { boot } from './boot.js';

boot();
render(html`<${App}/>`, document.getElementById('app'));
