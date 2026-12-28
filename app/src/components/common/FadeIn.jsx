/** Was a fade-in; pages now glide in as one piece (App), so this is a plain wrapper. */
export default function FadeIn({ children, className, style }) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
