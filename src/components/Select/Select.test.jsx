import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../i18n';
import Select from './Select';

afterEach(cleanup);

const open = () => fireEvent.keyDown(screen.getByRole('combobox', { name: 'Fruit' }), { key: 'ArrowDown' });
const fruits = ['Apple', 'Banana', 'Cherry', 'Date', 'Elderberry', 'Fig', 'Grape', 'Kiwi'].map((label) => ({ value: label.toLowerCase(), label }));

describe('Select', () => {
  it('shows the option of its value and hands back the value chosen', () => {
    const onChange = vi.fn();
    render(<Select label="Fruit" options={fruits.slice(0, 3)} value="banana" onChange={onChange} />);
    expect(screen.getByText('Banana')).toBeTruthy();
    open();
    fireEvent.click(screen.getByText('Cherry'));
    expect(onChange).toHaveBeenCalledWith('cherry');
  });

  it('takes any value, null included', () => {
    const onChange = vi.fn();
    const options = [
      { value: null, label: 'Server' },
      { value: 'true', label: 'On' },
    ];
    render(<Select label="Fruit" options={options} value={null} onChange={onChange} />);
    expect(screen.getByText('Server')).toBeTruthy();
    open();
    fireEvent.click(screen.getByText('On'));
    expect(onChange).toHaveBeenCalledWith('true');
  });

  it('searches from 3 options', () => {
    render(<Select label="Fruit" options={[fruits[0], fruits[2], fruits[6]]} value="apple" onChange={() => {}} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    fireEvent.change(input, { target: { value: 'gra' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Grape']);
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(screen.getByText('No result')).toBeTruthy();
  });

  it('takes no typing with 2 options', () => {
    render(<Select label="Fruit" options={fruits.slice(0, 2)} value="apple" onChange={() => {}} />);
    expect(screen.getByRole('combobox', { name: 'Fruit' }).getAttribute('inputmode')).toBe('none');
  });
});
