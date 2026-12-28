import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@texivora/ui/components/input-group';
import { Search, X } from 'lucide-react';
import * as React from 'react';

/** A search field with a button to clear it. More buttons can be its children. */
function SearchInput({
  value,
  onValueChange,
  disabled,
  children,
  ...props
}: Omit<
  React.ComponentProps<'input'>,
  'ref' | 'type' | 'value' | 'onChange'
> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  const input = React.useRef<HTMLInputElement>(null);

  return (
    <InputGroup data-disabled={disabled}>
      <InputGroupAddon>
        <Search aria-hidden='true' />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        type='search'
        value={value}
        disabled={disabled}
        // Not every browser has a button of its own, and none can be styled.
        className='[&::-webkit-search-cancel-button]:hidden'
        onChange={(event) => onValueChange(event.target.value)}
        {...props}
      />
      <InputGroupAddon align='inline-end' className='gap-1'>
        {value !== '' && (
          <InputGroupButton
            size='icon-xs'
            aria-label='Clear the search'
            className='cursor-pointer'
            onClick={() => {
              onValueChange('');
              input.current?.focus();
            }}
          >
            <X />
          </InputGroupButton>
        )}
        {children}
      </InputGroupAddon>
    </InputGroup>
  );
}

export { SearchInput };
