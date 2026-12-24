import { session } from './storage';
export const getTable = () => session.get('table');
export const setTable = (t: string | null) => session.set('table', t ?? '');
