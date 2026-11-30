import { createContext, useContext, type RefObject } from 'react';

export type ConfirmLogout = () => boolean | Promise<boolean>;
export const LogoutGuardContext = createContext<RefObject<ConfirmLogout | null> | null>(null);
export const useLogoutGuard = () => useContext(LogoutGuardContext);
