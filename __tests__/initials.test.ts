import { initialsOf } from '../src/components/LabelPreview';

describe('initialsOf', () => {
  it('takes the first letter of each word, up to 3', () => {
    expect(initialsOf('Frida Gutierrez')).toBe('F.G');
    expect(initialsOf('  michael   harper ')).toBe('M.H');
    expect(initialsOf('Ana Maria de la Cruz')).toBe('A.M.D');
    expect(initialsOf('')).toBe('');
  });

  it('uses the initials set for Amy Livergood', () => {
    expect(initialsOf('Amy Livergood')).toBe('A.D.L');
    expect(initialsOf(' amy  LIVERGOOD ')).toBe('A.D.L');
    expect(initialsOf('Amanda Ferguson')).toBe('A.F');
  });
});
