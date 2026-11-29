import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ClientPhotos } from '@/features/crm/ClientPhotos';
import { apiGet } from '@/services/api/client';

jest.mock('@/components/ui/Icon', () => ({ Icon: () => null }));
jest.mock('@/features/crm/ReferencePicker', () => ({ ReferencePicker: () => null }));
jest.mock('@/features/crm/components/CrmDesign', () => ({ CrmPage: () => null, crmStyles: {} }));
jest.mock('@/features/access/useAccess', () => ({
  useAccess: () => ({ data: { permissions: ['services.documents.view'] } }),
}));
jest.mock('@/features/auth/sessionStore', () => ({
  useSessionStore: () => ({ token: 'test', activeStore: { id: 'store' } }),
}));
jest.mock('@/services/api/client', () => ({
  registerApiContext: jest.fn(),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  httpClient: { get: jest.fn(), delete: jest.fn() },
}));
it('keeps each package gallery collapsed and does not fetch its photos until opened', async () => {
  const get = jest.mocked(apiGet).mockResolvedValue({ success: true, data: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const screen = render(
    <QueryClientProvider client={client}>
      <ClientPhotos clientId="12" packageId="pack" collapsible />
    </QueryClientProvider>,
  );
  expect(screen.getByText('Afficher les photos avant / après')).toBeTruthy();
  expect(get).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Afficher les photos avant / après'));
  await waitFor(() => expect(screen.getAllByText('Aucune photo enregistrée.')).toHaveLength(2));
  expect(get).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledWith('/crm-care/clients/12/photos', {
    params: { customer_service_package_id: 'pack', service_id: undefined, session_id: undefined },
  });
  fireEvent.press(screen.getByText('Masquer les photos'));
  expect(screen.getByText('Afficher les photos avant / après')).toBeTruthy();
  screen.unmount();
  client.clear();
});

it('shows before and after photos from different services of the same package session', async () => {
  jest
    .mocked(apiGet)
    .mockClear()
    .mockResolvedValue({
      success: true,
      data: [
        {
          uid: 'a',
          service_id: 'first',
          customer_service_package_id: 'pack',
          session_id: 'visit',
          stage: 'before',
          caption: 'Avant le soin',
        },
        {
          uid: 'b',
          service_id: 'second',
          customer_service_package_id: 'pack',
          session_id: 'visit',
          stage: 'after',
          caption: 'Après le soin',
        },
        {
          uid: 'c',
          service_id: 'second',
          customer_service_package_id: 'pack',
          session_id: 'other',
          stage: 'after',
          caption: 'Autre séance',
        },
      ],
    });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const screen = render(
    <QueryClientProvider client={client}>
      <ClientPhotos clientId="12" serviceId="first" packageId="pack" sessionId="visit" />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('Après le soin')).toBeTruthy());
  expect(screen.getByText('Avant le soin')).toBeTruthy();
  expect(screen.getByText('Avant')).toBeTruthy();
  expect(screen.getByText('Après')).toBeTruthy();
  expect(screen.queryByText('Autre séance')).toBeNull();
  screen.unmount();
  client.clear();
});
