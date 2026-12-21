import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const fakeMap = {
  addLayer: vi.fn(),
  removeLayer: vi.fn(),
  hasLayer: vi.fn(() => false),
  invalidateSize: vi.fn(),
  fitBounds: vi.fn(),
  setView: vi.fn(),
};
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div>{children}</div>,
  TileLayer: () => null,
  useMap: () => fakeMap,
}));

const { default: OccurrenceMap } = await import('../components/operation/OccurrenceMap');

const points = () => [
  { _id: 'o1', protocol: '00001', crimeType: 'Furto', priority: 'Alta', status: 'Em aberto', latitude: -4.2, longitude: -44.7 },
];
const cities = () => [{ _id: 'c1', name: 'Bacabal', latitude: -4.2, longitude: -44.8 }];

describe('OccurrenceMap framing', () => {
  it('keeps the zoom chosen by the user when the page re-renders or refreshes the same filter', () => {
    const view = render(<OccurrenceMap occurrences={points()} cities={cities()} frameKey="ano=2026" />);
    expect(fakeMap.fitBounds).toHaveBeenCalledTimes(1);
    // Clock ticks and live refreshes hand over new arrays for the same filter.
    view.rerender(<OccurrenceMap occurrences={points()} cities={cities()} frameKey="ano=2026" />);
    view.rerender(<OccurrenceMap occurrences={[...points(), ...points()]} cities={cities()} frameKey="ano=2026" />);
    expect(fakeMap.fitBounds).toHaveBeenCalledTimes(1);
  });

  it('frames the occurrences again when the filter changes', () => {
    fakeMap.fitBounds.mockClear();
    const view = render(<OccurrenceMap occurrences={points()} cities={cities()} frameKey="a" />);
    view.rerender(<OccurrenceMap occurrences={points()} cities={cities()} frameKey="b" />);
    expect(fakeMap.fitBounds).toHaveBeenCalledTimes(2);
  });
});
