import { useRouteContext } from '@tanstack/react-router';
import { Card } from '@texivora/card-ui-plugin';
import { defineViews } from '@texivora/plugin-sdk-react';
import { projects } from './index';

function NewCard() {
  const { projectCreation } = useRouteContext({ from: '/_studio' });

  return (
    <Card
      label='New project'
      icon='plus'
      href='/?createProject=true'
      onPress={() => projectCreation.start()}
    />
  );
}

export const views = defineViews(projects, { newCard: NewCard });
