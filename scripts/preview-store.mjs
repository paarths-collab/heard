import { cp, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join, resolve, extname, sep } from "node:path";
import { tmpdir } from "node:os";

/** Serve immutable generations; a failed or partial build never replaces one. */
export class PreviewStore {
  constructor(source) {
    this.source = resolve(source);
    this.generations = [];
    this.marker = null;
    this.refreshing = null;
  }
  async readMarker() {
    try { return await readFile(join(this.source, ".preview-ready"), "utf8"); }
    catch (error) { if (error.code === "ENOENT") return null; throw error; }
  }
  async refresh() {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.copyCompleteBuild();
    try { return await this.refreshing; }
    finally { this.refreshing = null; }
  }
  async copyCompleteBuild() {
    const before = await this.readMarker();
    if (this.generations.length && (!before || before === this.marker)) return false;
    await stat(join(this.source, "index.html"));
    const generation = await mkdtemp(join(tmpdir(), "communication-preview-"));
    try {
      await cp(this.source, generation, {recursive:true});
      if (await this.readMarker() !== before) {
        await rm(generation, {recursive:true,force:true});
        return false;
      }
      this.generations.unshift(generation);
      this.marker = before;
      for (const old of this.generations.splice(3)) await rm(old,{recursive:true,force:true});
      return true;
    } catch (error) {
      await rm(generation,{recursive:true,force:true});
      throw error;
    }
  }
  async read(pathname) {
    let relative = pathname === "/" ? "/index.html" : pathname;
    if (!extname(relative)) relative=relative.replace(/\/$/, "")+".html";
    const roots = /\.(?:html|txt)$/.test(relative) || relative === "/sw.js"
      ? this.generations.slice(0,1) : this.generations;
    for (const root of roots) {
      const file=resolve(root,"."+relative);
      if (!file.startsWith(root+sep)) throw new Error("Invalid preview path");
      try { return {body:await readFile(file),extension:extname(file)}; }
      catch (error) { if (error.code !== "ENOENT" && error.code !== "EISDIR") throw error; }
    }
    throw new Error("Preview file not found");
  }
  async close() {
    if (this.refreshing) await this.refreshing.catch(()=>{});
    await Promise.all(this.generations.splice(0).map(root=>rm(root,{recursive:true,force:true})));
  }
}
