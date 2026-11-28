import type { User } from "firebase/auth";
import { createLocalStorage, type LocalStore } from "../storage";
import { DATABASE_NAME } from "../storage/database";
import { getFirebase } from "./client";

const stores = new WeakMap<User, LocalStore>();

/** The auth observer and the popup completion must use the same repository. */
export function storageForUser(user: User): LocalStore {
  const { app, auth } = getFirebase();
  const owner = auth.currentUser;
  if (!owner || owner.uid !== user.uid)
    throw new Error("The signed-in account changed.");
  let store = stores.get(owner);
  if (!store) {
    const { projectId } = app.options;
    if (!projectId)
      throw new Error("A Firebase project is required for account storage.");
    // The old unscoped database can contain several people's selections. Its
    // last profileId is not evidence of ownership; never import it.
    const namespace = JSON.stringify([projectId, user.uid]);
    store = createLocalStorage(DATABASE_NAME + ":" + namespace);
    stores.set(owner, store);
  }
  return store;
}
