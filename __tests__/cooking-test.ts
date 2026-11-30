import {
  convertIngredient,
  ingredientFromQuestion,
  ingredientIn,
  needsIngredient,
} from '@/integrations/cooking';
import { convertTool } from '@/integrations/compute';

describe('cooking conversions', () => {
  it('gives cups of an ingredient in grams, approximately', () => {
    const r = convertTool(3, 'cups', 'grams', 'Convert 3 cups of flour to grams');
    expect(r).toMatch(/^3 cups of plain flour is about 380 grams\./);
    expect(r).toMatch(/approximate/);
    expect(convertTool(3, 'cups of flour', 'g')).toMatch(/about 380 grams/);
    expect(convertTool(1, 'cup', 'grams', '1 cup of sugar in grams')).toMatch(/about 205 grams/);
    expect(convertTool(200, 'grams', 'cups', '200g of butter in cups')).toMatch(/about 0\.9 cups/);
    expect(convertIngredient(2, 'tbsp', 'g', 'two tablespoons of honey')).toMatch(/about 42 grams/);
  });
  it('still converts plain units exactly', () => {
    expect(convertTool(2, 'cups', 'ml', 'cups of flour')).toMatch(/480 millilitres\.$/);
  });
  it('refuses an unknown ingredient or units that never convert', () => {
    expect(convertTool(3, 'cups', 'grams', 'Convert 3 cups of moon dust to grams')).toBeNull();
    expect(needsIngredient('cups', 'grams')).toBe(true);
    expect(
      convertTool(2, 'parsecs', 'teaspoons', 'Convert 2 parsecs to teaspoons of flour'),
    ).toBeNull();
    expect(needsIngredient('parsecs', 'teaspoons')).toBe(false);
    expect(convertTool(2, 'km', 'kg', 'flour')).toBeNull();
  });
  it('finds the longest ingredient name', () => {
    expect(ingredientIn('a cup of brown sugar')?.name).toBe('brown sugar');
    expect(ingredientIn('almond flour')?.name).toBe('almond flour');
    expect(ingredientIn('nothing here')).toBeNull();
  });
});

describe('a cooking conversion read from the request (handed to the sum tool)', () => {
  it('finds the amount, both units and the ingredient', () => {
    expect(ingredientFromQuestion('How many grams is 3 cups of flour?')).toMatch(
      /^3 cups of plain flour is about 380 grams\./,
    );
    expect(ingredientFromQuestion('200g of butter in cups')).toBeNull(); // "200g" is one word
    expect(ingredientFromQuestion('200 grams of butter in cups')).toMatch(/about 0\.9 cups/);
    expect(ingredientFromQuestion('two cups of sugar in grams please')).toMatch(/about 410 grams/);
  });
  it('is null for a plain sum or anything without all three', () => {
    expect(ingredientFromQuestion('What is 17 times 23?')).toBeNull();
    expect(ingredientFromQuestion('How many grams is 3 cups of gravel?')).toBeNull();
    expect(ingredientFromQuestion('3 cups to millilitres')).toBeNull();
  });
});
