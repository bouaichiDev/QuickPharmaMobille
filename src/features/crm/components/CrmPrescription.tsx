import { useState } from 'react';
import { Image, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/services/api/client';
import { preferences } from '@/services/storage/preferences';
import { useSessionStore } from '@/features/auth/sessionStore';
import { loadCarePhoto } from '../crmPhotos';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { Button } from '@/components/ui/Button';
import { useTranslation } from '@/i18n/useTranslation';
import { formatDate } from '@/utils/format';
import { errorMessage } from '@/utils/errorMessage';
import { itemName, record, unwrap, type CrmRecord } from '../crmApi';
import { escapeHtml, printCrmDocument } from '../documents';
import { CrmPage, crmStyles } from './CrmDesign';

const defaultFields = { name: true, age: false, phone: false };
const fieldLabels = { name: 'Nom', age: 'Âge', phone: 'Téléphone' };

export function CrmPrescription({
  customer,
  session,
}: {
  customer: CrmRecord;
  session: CrmRecord;
}) {
  const [visible, setVisible] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState('');
  const translator = useTranslation();
  const { locale } = translator;
  const lines = Array.isArray(session.prescription) ? session.prescription.map(record) : [];
  const account = useSessionStore((state) => state.session);
  const preferenceKey = `crm-prescription-fields:${account?.userId ?? 'anonymous'}`;
  const [fields, setFields] = useState(defaultFields);
  async function open() {
    const saved = await preferences.getJson<typeof defaultFields>(preferenceKey);
    setFields({ ...defaultFields, ...saved });
    setVisible(true);
  }
  const company = useQuery({
    queryKey: ['crm', account?.activeStore?.id, 'prescription-company', account?.userId],
    enabled: visible,
    queryFn: async () => {
      const value = unwrap(await apiGet('/company/show/1'));
      return record(Array.isArray(value) ? value[0] : value);
    },
  }).data;
  const logoPath =
    company?.id && company.image
      ? `/images?filename=${encodeURIComponent(`Company/${company.id}/logo/${company.image}`)}`
      : '';
  const logo = useQuery({
    queryKey: ['crm', account?.activeStore?.id, 'prescription-logo', logoPath],
    enabled: visible && !!logoPath,
    queryFn: ({ signal }) => loadCarePhoto(logoPath, {}, signal),
    retry: false,
  }).data;
  const center = [
    company?.Name || account?.activeStore?.name,
    company?.Address,
    company?.Phone,
    company?.Email,
  ]
    .filter(Boolean)
    .map(String);
  const service = session.customer_service_package_id
    ? itemName(record(session.customer_service_package ?? session.service_package)) || 'Forfait'
    : itemName(record(session.service)) || 'Séance de soins';
  const date = session.session_date ? formatDate(String(session.session_date), locale) : '';
  const clinician = itemName(record(session.employee));
  const today = new Date();
  const birth = new Date(`${String(customer.date_of_birth ?? '').slice(0, 10)}T00:00:00`);
  const birthdayPending =
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
  const age = today.getFullYear() - birth.getFullYear() - Number(birthdayPending);
  const patient = [
    fields.name ? itemName(customer) : '',
    fields.age
      ? `Âge : ${age >= 0 ? `${age} ans${customer.birth_date_estimated ? ' (estimé)' : ''}` : '—'}`
      : '',
    fields.phone ? `Téléphone : ${customer.Phone || customer.phone || '—'}` : '',
  ].filter(Boolean);
  const schedule = [date, service, clinician].filter(Boolean);
  async function print() {
    setPrinting(true);
    setError('');
    const html = escapeHtml;
    try {
      await printCrmDocument(
        `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Ordonnance</title>
        <style>@page{size:A4;margin:18mm}body{font:14px Arial;color:#102033}
        header,footer{border-bottom:1px solid #a5ccc8;padding:0 0 16px}header img{max-width:160px;max-height:64px}
        h1{color:#134e4a}section{border-bottom:1px solid #ddd;margin:24px 0;break-inside:avoid}
        p{white-space:pre-wrap;margin:6px 0}footer{border:0;border-top:1px solid #ddd;margin-top:48px;padding-top:24px;min-height:35mm;text-align:right;break-inside:avoid}</style></head><body>
        <header>${logo ? `<img src="${html(logo)}" alt="">` : ''}${center.map((text) => `<p>${html(text)}</p>`).join('')}</header>
        <h1>Ordonnance</h1>${[...patient, ...schedule].map((text) => `<p>${html(text)}</p>`).join('')}
        ${lines.map((line, index) => `<section><h3>${index + 1}. ${html(line.name)}</h3><p>${[line.dosage, line.frequency, line.duration].filter(Boolean).map(html).join(' · ')}</p>${line.instructions ? `<p>${html(line.instructions)}</p>` : ''}</section>`).join('')}
        <footer>Signature et cachet</footer></body></html>`,
      );
    } catch (cause) {
      setError(errorMessage(cause, translator));
    } finally {
      setPrinting(false);
    }
  }
  if (!lines.length) return null;
  return (
    <>
      <View style={{ gap: 8 }}>
        <AppText variant="labelLg">Ordonnance · {service}</AppText>
        <AppText variant="bodySm" color="outline">
          {date} · {lines.length} ligne{lines.length > 1 ? 's' : ''}
        </AppText>
        <Button
          label="Voir l’ordonnance"
          icon="receipt-long"
          variant="tonal"
          onPress={() => void open()}
        />
      </View>
      <CrmPage
        visible={visible}
        title="Ordonnance"
        onClose={() => setVisible(false)}
        footer={
          <>
            <Button
              label="Fermer"
              variant="tonal"
              onPress={() => setVisible(false)}
              style={{ flex: 1 }}
            />
            <Button
              label="Imprimer"
              icon="print"
              loading={printing}
              onPress={() => void print()}
              style={{ flex: 1 }}
            />
          </>
        }
      >
        <View style={crmStyles.inset}>
          <AppText variant="labelLg">Informations du patient sur l’ordonnance</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(fieldLabels) as (keyof typeof defaultFields)[]).map((field) => (
              <Chip
                key={field}
                label={fieldLabels[field]}
                selected={fields[field]}
                onPress={() => {
                  const next = { ...fields, [field]: !fields[field] };
                  setFields(next);
                  void preferences.setJson(preferenceKey, next);
                }}
              />
            ))}
          </View>
        </View>
        <View style={crmStyles.card}>
          {logo ? (
            <Image source={{ uri: logo }} style={{ width: 160, height: 64 }} resizeMode="contain" />
          ) : null}
          {center.map((text, index) => (
            <AppText key={index}>{text}</AppText>
          ))}
          <AppText variant="headlineMd">Ordonnance</AppText>
          {patient.map((text, index) => (
            <AppText key={index}>{text}</AppText>
          ))}
          {schedule.map((text, index) => (
            <AppText key={index} color="outline">
              {text}
            </AppText>
          ))}
          {lines.map((line, index) => (
            <View key={index} style={crmStyles.inset}>
              <AppText variant="labelLg">
                {index + 1}. {String(line.name)}
              </AppText>
              <AppText>
                {[line.dosage, line.frequency, line.duration].filter(Boolean).join(' · ')}
              </AppText>
              {line.instructions ? <AppText>{String(line.instructions)}</AppText> : null}
            </View>
          ))}
          <AppText style={{ textAlign: 'right', minHeight: 80 }}>Signature et cachet</AppText>
        </View>
        {error ? <AppText color="error">{error}</AppText> : null}
      </CrmPage>
    </>
  );
}
