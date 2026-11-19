import { firebaseError } from "./client";

export function FirebaseConfigNotice() {
  if (!firebaseError) return null;
  return (
    <section role="alert" aria-label="Firebase setup">
      <h2>Firebase is unavailable</h2>
      <p>{firebaseError.message}</p>
      <p>
        Built-in essential phrases are available. Phrase changes last for this
        session.
      </p>
    </section>
  );
}
