import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { CrmPrescription } from '@/features/crm/components/CrmPrescription';
import { printCrmDocument } from '@/features/crm/documents';
import { preferences } from '@/services/storage/preferences';

jest.mock('@/components/ui/Icon', () => ({ Icon: () => null }));
jest.mock('@/features/crm/components/CrmDesign', () => ({
  CrmPage: ({
    visible,
    children,
    footer,
  }: {
    visible: boolean;
    children: React.ReactNode;
    footer: React.ReactNode;
  }) =>
    visible ? (
      <>
        {children}
        {footer}
      </>
    ) : null,
  crmStyles: {},
}));
jest.mock('@/features/auth/sessionStore', () => ({
  useSessionStore: (selector: (state: unknown) => unknown) =>
    selector({ session: { userId: 'account', activeStore: { id: 'store' } } }),
}));
jest.mock('@/services/api/client', () => ({
  registerApiContext: jest.fn(),
  apiGet: jest.fn().mockResolvedValue([{ Name: 'Centre Démo' }]),
}));
jest.mock('@/services/storage/preferences', () => ({
  preferences: { getJson: jest.fn(), setJson: jest.fn() },
}));
jest.mock('@/features/crm/documents', () => ({
  escapeHtml: String,
  printCrmDocument: jest.fn(),
}));

it('uses the same patient field choices in the preview and printed prescription', async () => {
  jest.mocked(preferences.getJson).mockResolvedValue({ name: false, age: false, phone: false });
  const client = new QueryClient();
  const screen = render(
    <QueryClientProvider client={client}>
      <CrmPrescription
        customer={{ name: 'Patient Démo', Phone: '0000000000' }}
        session={{
          prescription: [{ name: 'Produit Démo', instructions: 'Instructions fictives' }],
        }}
      />
    </QueryClientProvider>,
  );

  fireEvent.press(screen.getByText('Voir l’ordonnance'));
  await screen.findByText('Centre Démo');
  expect(screen.queryByText('Patient Démo')).toBeNull();
  fireEvent.press(screen.getByText('Téléphone'));
  expect(screen.getByText('Téléphone : 0000000000')).toBeTruthy();
  expect(preferences.setJson).toHaveBeenCalledWith('crm-prescription-fields:account', {
    name: false,
    age: false,
    phone: true,
  });
  fireEvent.press(screen.getByText('Imprimer'));
  await waitFor(() => expect(printCrmDocument).toHaveBeenCalledTimes(1));
  const [html] = jest.mocked(printCrmDocument).mock.calls[0]!;
  expect(html).toContain('Téléphone : 0000000000');
  expect(html).toContain('Signature et cachet');
  expect(html).not.toContain('Patient Démo');
  screen.unmount();
  client.clear();
});
