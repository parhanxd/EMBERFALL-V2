// save.js — Save/load system (dokumen teknis V2 §13). Progress is stored as JSON in
// localStorage under SAVE_KEY; version '2.0' is validated on load. The storage
// backend is injectable so the system is testable in Node.
import { SAVE_KEY } from '../config.js';

export class SaveSystem {
  constructor(storage) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this.version = '2.0';
  }

  get key() {
    return SAVE_KEY;
  }

  hasSave() {
    if (!this.storage) return false;
    try {
      return this.storage.getItem(SAVE_KEY) !== null;
    } catch (err) {
      return false;
    }
  }

  save(data) {
    if (!this.storage) return false;
    try {
      const payload = { version: this.version, timestamp: Date.now(), ...data };
      this.storage.setItem(SAVE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      return false;
    }
  }

  load() {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed.version !== this.version) return null;
      return parsed;
    } catch (err) {
      return null;
    }
  }

  deleteSave() {
    if (!this.storage) return;
    try {
      this.storage.removeItem(SAVE_KEY);
    } catch (err) { /* storage is best-effort */ }
  }
}
