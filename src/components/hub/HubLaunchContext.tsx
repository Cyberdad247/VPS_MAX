import React, { createContext, useContext } from 'react';
import type { HubEndpointNode, HubHandoffTarget, HubRealm } from './realmHubData';

interface HubLaunchContextValue {
  openRealmLaunch: (realm: HubRealm, node?: HubEndpointNode) => void;
  openChannelLaunch: (
    realm: HubRealm,
    routeLabel: string,
    routeUri: string,
    target: HubHandoffTarget
  ) => void;
  jumpToNexus: () => void;
}

const HubLaunchContext = createContext<HubLaunchContextValue | null>(null);

export const HubLaunchProvider: React.FC<{
  value: HubLaunchContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <HubLaunchContext.Provider value={value}>{children}</HubLaunchContext.Provider>
);

export function useHubLaunch(): HubLaunchContextValue | null {
  return useContext(HubLaunchContext);
}
