import React from 'react';
import { normalizeError } from '../services/error-service';
import { recordDiagnostic } from '../services/diagnostics';

export function createRetryableLazy<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  maxRetries = 2,
  feature = 'lazy-view-loader',
) {
  const loadWithRetries = () =>
    new Promise<{ default: T }>((resolve, reject) => {
      let attempts = 0;
      const attempt = () => {
        loader()
          .then(resolve)
          .catch((err) => {
            attempts++;
            if (attempts <= maxRetries) {
              setTimeout(attempt, 500 * attempts);
            } else {
              const appError = normalizeError(err, {
                feature,
                fallbackCode: 'ERR_APP_CHUNK_LOAD',
              });
              recordDiagnostic(appError, 'internal');
              reject(err);
            }
          });
      };
      attempt();
    });

  let LazyComp = React.lazy(loadWithRetries);
  const Wrapper: React.FC<React.ComponentProps<T>> & { reset: () => void } = ((props: any) => {
    return <LazyComp {...props} />;
  }) as any;
  Wrapper.reset = () => {
    LazyComp = React.lazy(loadWithRetries);
  };
  return Wrapper;
}
