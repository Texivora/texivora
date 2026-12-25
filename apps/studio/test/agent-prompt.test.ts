import { describe, expect, it } from 'vite-plus/test';
import { themePrompt } from '../src/routes/_studio/projects/-components/theme/import/agent-prompt';

const project = {
  projectName: 'Acme site',
  address: 'https://studio.example/mcp',
  connect: 'Add the server.',
};

describe('theme prompt', () => {
  it('asks for what the person wrote, in their project', () => {
    const prompt = themePrompt({
      ...project,
      wish: '  Like acme.com, but warmer \n',
    });

    expect(prompt).toContain('What I want: Like acme.com, but warmer\n');
    expect(prompt).toContain('my Texivora project “Acme site”.');
    expect(prompt).toContain(project.address);
    expect(prompt).toContain(project.connect);
  });

  it('has the agent ask when nothing was written', () => {
    expect(themePrompt({ ...project, wish: ' \n' })).toContain(
      'What I want: I haven’t decided yet. Ask me before you start',
    );
  });

  it('names only a project the person named', () => {
    const prompt = themePrompt({
      ...project,
      projectName: undefined,
      wish: '',
    });

    expect(prompt).toContain('Make a theme for one of my Texivora projects.');
    expect(prompt).toContain('If you can’t tell which one it is, ask me.');
  });
});
