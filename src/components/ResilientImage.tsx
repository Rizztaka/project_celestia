import React, { useEffect, useState } from 'react';

export interface ResilientImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallback?: React.ReactNode;
}

/**
 * Renders an external asset image and falls back cleanly when offline or blocked without broken-image icons.
 */
export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  fallback = null,
  onError,
  ...rest
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
      {...rest}
    />
  );
};
