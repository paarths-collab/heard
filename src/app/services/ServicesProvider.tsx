import { createContext, type PropsWithChildren } from "react";

const services = {};
export const ServicesContext = createContext(services);

export function ServicesProvider({ children }: PropsWithChildren) {
  return (
    <ServicesContext.Provider value={services}>
      {children}
    </ServicesContext.Provider>
  );
}
