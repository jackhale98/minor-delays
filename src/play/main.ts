import { mount } from 'svelte';
import App from './App.svelte';
import './style.css';

mount(App, { target: document.getElementById('app')! });
// It's been up a while, so the page can try again if a later one isn't. Any sooner, and one that's still missing something would never stop.
setTimeout(() => { try { sessionStorage.removeItem('again'); } catch { /* storage is blocked */ } }, 6e3);
