import {
  drawnLinkWords,
  type PageDocument,
  type WordLink,
} from '@texivora/kernel';
import { ActionLink } from './action-link';

/** A text's words with its links, which open in Preview. */
export function TextPieces({
  pieces,
  model,
  following,
  onFollow,
}: {
  pieces: (string | WordLink)[];
  model: PageDocument;
  following: boolean;
  onFollow?: ((pageId: string) => void) | undefined;
}) {
  return pieces.map((piece, index) => {
    if (typeof piece === 'string') {
      return piece;
    }

    if (!following) {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: pieces are drawn in order.
        <span key={index} className='whitespace-pre-line underline'>
          {drawnLinkWords(piece.words)}
        </span>
      );
    }

    return (
      <ActionLink
        // biome-ignore lint/suspicious/noArrayIndexKey: pieces are drawn in order.
        key={index}
        action={piece.action}
        model={model}
        className='pointer-events-auto relative inline h-auto cursor-pointer rounded-none p-0 align-baseline font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-line text-inherit underline hover:bg-transparent hover:text-inherit'
        onFollow={onFollow}
      >
        {drawnLinkWords(piece.words)}
      </ActionLink>
    );
  });
}
