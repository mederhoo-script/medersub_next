import { StyleSheet } from 'react-native';
export const C = {
  navy: '#101B3D', blue: '#2864E8', blueSoft: '#EAF0FF', pink: '#E83E8C',
  bg: '#F5F7FB', card: '#FFFFFF', text: '#17213B', muted: '#77819A',
  border: '#E7EAF1', green: '#16865B', greenSoft: '#E7F7EF',
  red: '#C83D4D', redSoft: '#FDECEF', amber: '#A56B12', amberSoft: '#FFF5DF'
};
export const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { padding: 20, paddingBottom: 36 },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: C.border },
  heading: { color: C.text, fontSize: 23, fontWeight: '800' },
  subheading: { color: C.muted, fontSize: 13, lineHeight: 19 },
  label: { color: C.text, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, color: C.text, fontSize: 15 },
  button: { backgroundColor: C.blue, paddingVertical: 15, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  outlineButton: { borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }
});