/**
 * Angular folded N rendered from the approved Nexora Executive UI
 * Master Reference V1. No separate brand vector was in the repository.
 */
export function NexoraBrandMark({ size = 36 }: { readonly size?: number }) {
  return (
    <svg
      data-testid="nexora-brand-mark"
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-hidden="true"
      focusable="false"
    >
      <polygon points="3,32 3,4 12,4 18,16 18,4 27,4 27,32 18,32 12,20 12,32" fill="#00C8FF" />
      <polygon points="12,20 18,16 18,32 12,32" fill="#087CFF" />
      <polygon points="18,4 27,4 33,10 24,10" fill="#7EE8FF" />
    </svg>
  );
}
