// @vitest-environment node
import { afterEach, expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PreviewStore } from "./preview-store.mjs";
const owned=[];
afterEach(async()=>{for(const cleanup of owned.splice(0).reverse()) await cleanup();});
async function fixture(){
 const root=await mkdtemp(join(tmpdir(),"preview-fixture-")); owned.push(()=>rm(root,{recursive:true,force:true}));
 const source=join(root,"out"); await mkdir(join(source,"_next/static"),{recursive:true});
 await writeFile(join(source,"index.html"),"old complete page");
 await writeFile(join(source,"_next/static/old.js"),"old client chunk");
 await writeFile(join(source,".preview-ready"),"build-1");
 const store=new PreviewStore(source); owned.push(()=>store.close()); await store.refresh();
 return {source,store};
}
it("keeps the working page and client assets when a build deletes its output",async()=>{
 const {source,store}=await fixture(); await rm(source,{recursive:true});
 expect(await store.refresh()).toBe(false);
 expect((await store.read("/")).body.toString()).toBe("old complete page");
 expect((await store.read("/_next/static/old.js")).body.toString()).toBe("old client chunk");
});
it("does not serve a partial first export", async () => {
 const { source } = await fixture();
 await rm(join(source, ".preview-ready"));
 const store = new PreviewStore(source);
 owned.push(() => store.close());
 expect(await store.refresh()).toBe(false);
 await expect(store.read("/")).rejects.toThrow("Preview file not found");
});
it("switches only after a completion marker and retains chunks needed by older tabs",async()=>{
 const {source,store}=await fixture();
 await writeFile(join(source,"index.html"),"new complete page");
 await writeFile(join(source,"_next/static/new.js"),"new client chunk");
 await rm(join(source,"_next/static/old.js"));
 expect(await store.refresh()).toBe(false);
 expect((await store.read("/")).body.toString()).toBe("old complete page");
 await writeFile(join(source,".preview-ready"),"build-2"); expect(await store.refresh()).toBe(true);
 expect((await store.read("/")).body.toString()).toBe("new complete page");
 expect((await store.read("/_next/static/old.js")).body.toString()).toBe("old client chunk");
 expect((await store.read("/_next/static/new.js")).body.toString()).toBe("new client chunk");
 await expect(store.read("/../../private-file.js")).rejects.toThrow("Invalid preview path");
});
