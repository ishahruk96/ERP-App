import React from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type AnyRecord = Record<string, any>;
export type SalesFormProps = { value: AnyRecord; onChange: (next: AnyRecord) => void };

const hidden = (key: string) => /(id|createdby|updatedby|createdat|updatedat|createddate|updateddate)$/i.test(key);
const title = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const numeric = (key: string) => /(amount|percent|price|quantity|balance|limit|days|target|charge|tax|discount|minQuantity|unitPrice)/i.test(key);
const dateLike = (key: string) => /(date|time|at)$/i.test(key);
const required = (key: string) => /^(customerName|groupName|productName|quotationDate|orderDate|invoiceDate|paymentDate|returnDate|customerID|productID|employeeID|amount|quantity)$/i.test(key);

export function validateSalesForm(value: AnyRecord) {
  const errors: string[] = [];
  Object.entries(value).forEach(([key, raw]) => {
    if (hidden(key) || Array.isArray(raw) || raw && typeof raw === "object") return;
    const text = raw === null || raw === undefined ? "" : String(raw).trim();
    if (required(key) && !text) errors.push(`${title(key)} is required.`);
    if (text && numeric(key) && Number.isNaN(Number(raw))) errors.push(`${title(key)} must be a valid number.`);
  });
  Object.entries(value).forEach(([key, raw]) => {
    if (Array.isArray(raw)) raw.forEach((line, index) => {
      if (!line || typeof line !== "object") return;
      if (line.quantity !== undefined && (!line.quantity || Number(line.quantity) <= 0)) errors.push(`${title(key)} line ${index + 1}: quantity must be greater than zero.`);
      if (line.productID !== undefined && !line.productID) errors.push(`${title(key)} line ${index + 1}: product is required.`);
    });
  });
  return errors;
}

export default function SalesForm({ value, onChange }: SalesFormProps) {
  const update = (key: string, next: any) => onChange({ ...value, [key]: next });
  const fields = Object.entries(value).filter(([key, raw]) => !hidden(key) && !Array.isArray(raw) && !(raw && typeof raw === "object"));
  const arrays = Object.entries(value).filter(([key, raw]) => !hidden(key) && Array.isArray(raw));
  return <View>
    <View style={styles.grid}>
      {fields.map(([key, raw]) => {
        const bool = typeof raw === "boolean";
        return <View key={key} style={styles.field}>
          <Text style={styles.label}>{title(key)}{required(key) ? " *" : ""}</Text>
          {bool ? <TouchableOpacity style={[styles.switch, raw && styles.switchOn]} onPress={() => update(key, !raw)}><View style={[styles.knob, raw && styles.knobOn]} /><Text style={[styles.switchText, raw && styles.switchTextOn]}>{raw ? "Active" : "Inactive"}</Text></TouchableOpacity> : <TextInput value={raw === null || raw === undefined ? "" : String(raw)} onChangeText={(text) => update(key, numeric(key) ? (text === "" ? "" : Number(text)) : text)} placeholder={dateLike(key) ? "YYYY-MM-DD or date-time" : `Enter ${title(key).toLowerCase()}`} placeholderTextColor="#9aacbf" keyboardType={numeric(key) ? "decimal-pad" : "default"} style={styles.input} />}
        </View>;
      })}
    </View>
    {arrays.map(([key, raw]) => <View key={key} style={styles.lines}><View style={styles.linesHeader}><Text style={styles.sectionTitle}>{title(key)}</Text><TouchableOpacity style={styles.addLine} onPress={() => update(key, [...raw, { productID: "", description: "", quantity: 1, unitPrice: 0, discountPercent: 0, taxPercent: 0 }])}><Text style={styles.addLineText}>+ Add line</Text></TouchableOpacity></View>{raw.length === 0 && <Text style={styles.hint}>No lines added yet.</Text>}{raw.map((line: AnyRecord, index: number) => <View style={styles.lineCard} key={`${key}-${index}`}><View style={styles.lineTitle}><Text style={styles.lineNumber}>Line {index + 1}</Text><TouchableOpacity onPress={() => update(key, raw.filter((_: any, i: number) => i !== index))}><Text style={styles.remove}>Remove</Text></TouchableOpacity></View>{Object.entries(line).filter(([field]) => !hidden(field)).map(([field, fieldValue]) => <View key={field} style={styles.lineField}><Text style={styles.smallLabel}>{title(field)}</Text><TextInput value={fieldValue === null || fieldValue === undefined ? "" : String(fieldValue)} onChangeText={(text) => { const next = raw.map((item: AnyRecord, i: number) => i === index ? { ...item, [field]: numeric(field) ? (text === "" ? "" : Number(text)) : text } : item); update(key, next); }} keyboardType={numeric(field) ? "decimal-pad" : "default"} style={styles.lineInput} /></View>)}</View>)}</View>)}
  </View>;
}

const styles = StyleSheet.create({ grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 }, field: { width: "48.5%", minWidth: 145 }, label: { color: "#526b88", fontSize: 11, fontWeight: "700", marginBottom: 5 }, input: { minHeight: 44, borderWidth: 1, borderColor: "#d8e3ee", backgroundColor: "#fbfdff", borderRadius: 9, paddingHorizontal: 11, color: "#193451", fontSize: 13 }, switch: { minHeight: 44, borderWidth: 1, borderColor: "#d8e3ee", borderRadius: 9, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#f8fafc" }, switchOn: { borderColor: "#8bc4a0", backgroundColor: "#effaf2" }, knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#9aacbf" }, knobOn: { backgroundColor: "#15803d" }, switchText: { color: "#71839a", fontSize: 12, fontWeight: "700" }, switchTextOn: { color: "#15803d" }, lines: { marginTop: 18 }, linesHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }, sectionTitle: { color: "#193451", fontSize: 15, fontWeight: "800" }, addLine: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 7, backgroundColor: "#e8f3ff" }, addLineText: { color: "#1261a6", fontSize: 11, fontWeight: "800" }, hint: { color: "#71839a", fontSize: 12, paddingVertical: 8 }, lineCard: { borderWidth: 1, borderColor: "#e0e8f1", borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: "#fbfdff" }, lineTitle: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }, lineNumber: { color: "#193451", fontWeight: "800", fontSize: 12 }, remove: { color: "#b42318", fontSize: 11, fontWeight: "700" }, lineField: { marginBottom: 7 }, smallLabel: { color: "#71839a", fontSize: 10, marginBottom: 3 }, lineInput: { minHeight: 38, borderWidth: 1, borderColor: "#d8e3ee", borderRadius: 7, paddingHorizontal: 9, color: "#193451", fontSize: 12, backgroundColor: "#fff" } });
