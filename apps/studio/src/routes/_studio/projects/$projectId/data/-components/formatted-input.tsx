import { maximumFormattedText } from '@texivora/kernel';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import { Textarea } from '@texivora/ui/components/textarea';
import { Article } from '../../../-components/article';

/** Edits a formatted text as Markdown, with a preview of how it looks. */
export function FormattedInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Tabs defaultValue='write' className='gap-2'>
      <TabsList>
        <TabsTrigger value='write'>Write</TabsTrigger>
        <TabsTrigger value='preview'>Preview</TabsTrigger>
      </TabsList>
      <TabsContent value='write' className='space-y-1.5'>
        <Textarea
          id={id}
          maxLength={maximumFormattedText}
          value={value}
          disabled={disabled}
          className='max-h-[60vh] min-h-48 font-mono text-xs'
          onChange={(event) => onChange(event.target.value)}
        />
        <p className='text-xs text-muted-foreground'>
          Uses Markdown: ## Heading, **bold**, - list, [link](https://…)
        </p>
      </TabsContent>
      <TabsContent
        value='preview'
        className='max-h-[60vh] min-h-48 overflow-y-auto rounded-md border p-3 text-sm'
      >
        {value.trim() ? (
          <Article text={value} />
        ) : (
          <p className='text-muted-foreground'>Nothing to preview yet</p>
        )}
      </TabsContent>
    </Tabs>
  );
}
