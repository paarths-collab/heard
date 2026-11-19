/** Call to stop receiving updates from a `subscribe` or `on...Change` method. */
export type Unsubscribe = () => void;

/** Callback that receives the latest value from a subscription. */
export type Listener<T> = (value: T) => void;
