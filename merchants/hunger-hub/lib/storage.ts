import { createStorage } from '../../../src/core/storage';
import { config } from '../config';
export const { store, session } = createStorage(config.storagePrefix);
