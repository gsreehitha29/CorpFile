import { createCorpFileApiClient } from './apiClient.ts';
import { loadBundledClient } from './bundledClient.ts';
import { withBundledFallback } from './resilientClient.ts';

/** The client every page uses: hosted API first, bundled copy when it is asleep. */
export const apiClient = withBundledFallback(createCorpFileApiClient(), loadBundledClient);
