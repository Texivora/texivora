import mark from '../assets/mark.svg';

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2">
      <img src={mark} alt="" className="size-8 rounded-md" />
      <span>Texivora</span>
    </span>
  );
}
