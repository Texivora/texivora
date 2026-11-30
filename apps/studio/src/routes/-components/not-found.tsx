import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardHeader, CardTitle } from '@management-platform/ui/components/card';

export function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1>Page not found</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <a href="/studio">Return to Studio</a>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
