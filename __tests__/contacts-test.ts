import { contactNamedIn } from '../src/integrations/contacts';

describe('contactNamedIn', () => {
  const list = [
    { name: 'Ines Varga', nickname: null, phones: [], emails: [] },
    { name: 'Sam Lee', nickname: null, phones: [], emails: [] },
    { name: 'Sam Okafor', nickname: 'Sammy', phones: [], emails: [] },
  ];
  it('finds the one contact whose first name is a word of the text', () => {
    expect(contactNamedIn('Ines’s birthday', list)?.name).toBe('Ines Varga');
    expect(contactNamedIn('how long until Ines birthday', list)?.name).toBe('Ines Varga');
  });
  it('a nickname counts; two first names or none give null', () => {
    expect(contactNamedIn('Sammy', list)?.name).toBe('Sam Okafor');
    expect(contactNamedIn('Sam', list)).toBeNull();
    expect(contactNamedIn('the big day', list)).toBeNull();
  });
});
