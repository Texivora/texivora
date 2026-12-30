import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';

export function RootError() {
  return (
    <main className='flex min-h-svh items-center justify-center p-6'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle>
            <h1>Something went wrong</h1>
          </CardTitle>
          <CardDescription>
            Please try again. Your request could not be completed.
          </CardDescription>
        </CardHeader>
        <CardContent className='flex gap-2'>
          <Button asChild>
            <a href='/'>Return to Studio</a>
          </Button>
          <Button asChild variant='outline'>
            <a href='/recovery'>Choose plugins</a>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
