import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { useEditor } from './editor';

/** The name of the page or component, edited in Studio's header. */
export function NameField() {
  const {
    state: { form, formId, disabled },
  } = useEditor();

  return (
    <form.Field name='name'>
      {(field) => (
        <Field className='min-w-0 max-w-48 gap-0'>
          <FieldLabel htmlFor='page-name' className='sr-only'>
            Page name
          </FieldLabel>
          <Input
            form={formId}
            id='page-name'
            disabled={disabled}
            value={field.state.value}
            maxLength={100}
            className='h-8 min-w-0 border-transparent bg-transparent px-2 text-sm font-medium shadow-none hover:bg-muted/60 focus-visible:bg-background'
            onChange={(event) => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
          />
          <FieldError errors={field.state.meta.errors} />
        </Field>
      )}
    </form.Field>
  );
}
