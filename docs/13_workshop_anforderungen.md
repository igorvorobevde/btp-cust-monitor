# 13 – Anforderungen aus dem Workshop mit HYDAC (Bestandskunden, Neukunden, Lieferadressen)

Stand 30.11.2026. Quelle: Zusammenfassung des Anforderungs-Workshops mit HYDAC (Fachbereich, Podesky, Dervishi); die Aufnahme und der Miro-Bereich (Australien) stehen noch aus. Dieses Dokument hält fest, **was gefordert wurde, was davon entschieden ist, was offen ist und wer es klärt**. Die Umsetzung steht im Backlog ([06](06_backlog.md), F-27 ff. und B-09 ff.); Fachlogik, Vertrag und UI werden mit dem jeweiligen Backlog-Punkt in [01](01_fachkonzept.md), [03](03_service_vertrag.md) und [04](04_ui_spezifikation.md) nachgezogen.

Status: **entschieden** = im Workshop festgelegt · **offen** = Rückfrage an HYDAC (§3) · **extern** = hängt an TechDivision (§4) · **Prüfung** = SAP-Prüfung durch purplecat (§5).

## 1. Anforderungen

| Nr. | Anforderung | Status | Bewertung | Backlog |
|---|---|---|---|---|
| W-01 | Bestandskunden: nach „Erneut bearbeiten“ wieder alle 6 Optionen, auch „In Klärung“ (falsch verknüpfter Vorgang muss ggf. erst mit dem Kunden geklärt werden). | entschieden | Lücke: RESET löscht das Klärungskennzeichen nicht, und „In Klärung“ gibt es nur im Status 000. | F-27 |
| W-02 | „Umwandeln in Neukunde“: danach sind Kunde, Ansprechpartner und Vertriebsdaten editierbar; bei Neukunden werden Company und Ansprechpartner zusammen geändert. | entschieden | Vorhanden (Draft über alle Abschnitte). | – |
| W-03 | „Manuell erledigt“ (z. B. Testdaten im Produktivsystem) bekommt ein Kommentarfeld; keine Notification, keine SAP-Änderung; „Erneut bearbeiten“ danach ohne SAP-Auswirkung. | entschieden (Pflicht/optional: F5) | Neuer Parameter an `completeManually` (Vertragsänderung). | F-28 |
| W-04 | Ablehnungsgrund bleibt Pflicht, Beschriftung „Begründung“ bzw. „Grund“. | entschieden | Nur Text. | F-29 |
| W-05 | „Zuordnung zu Debitor ändern“ öffnet direkt die Eingabe der GP-Nummer mit SAP-Suche, ohne Hinweismeldung, ohne Vorschläge. | entschieden (Rückfrage fremde Magento-Company: F3) | Vorhanden: Parameterdialog mit Wertehilfe `BusinessPartners`. | – |
| W-06 | Neukunden: 5 Optionen; statt „Zuordnung ändern“/„Umwandeln in Neukunde“ gibt es „Dublette“, danach ist der Vorgang ein Bestandskunde. | entschieden | Vorhanden (CHNG_OLD → `CH_DEB`/130). | – |
| W-07 | Freigabe: „Freigeben“ und „Ablehnen“; Ablehnen wie „Anfrage ablehnen“ mit Begründung. | entschieden | Vorhanden (dieselbe Aktion `rejectRequest`). | – |
| W-08 | Lieferadressen: Bereich Kunde (Hauptdaten) entfällt. | entschieden | `UI.Hidden` am Abschnitt. | F-30 |
| W-09 | Alle ID-Felder zeigen zusätzlich die Bezeichnung (z. B. Anrede 0002 mit Text). | entschieden (Felder und Werte: F12) | Codelisten + `Common.Text` (Vertragsänderung). Anrede/Land/Sprache umgesetzt mit F-31 (ohne Reuse-Typen, T-02 bleibt offen); Vertriebsdaten folgen mit F12. | F-31 |
| W-10 | „Info Release“ wird aus der Anzeige entfernt. | entschieden (welches Element: F4) | Spalte und/oder Feldgruppe entfernen. | F-32 |
| W-11 | Lieferadressen: „Assign“ heißt „Duplicate“ und öffnet eine Auswahltabelle mit hervorgehobenen SAP-Treffern. | entschieden (Details: F9) | Neuer Schritt für `CR_WE` (heute gibt es keinen Zuordnungsschritt), neue Aktion und Status. | F-33 |
| W-12 | Rollen: Freigabe-Rolle hat alle Funktionen, zweite Rolle nur Anlegen und Verknüpfen. | offen (F2) | Rollen-/Berechtigungsänderung (`xs-security.json`). | F-34 |
| W-13 | Status „Initial“ soll „Neukunde“ heißen. | offen (F14) | Status 000 gilt auch für Bestandskunden und Ansprechpartner. | F-35 |
| W-14 | Monitor zeigt, ob hinter einem Vorgang ein Kundenauftrag steckt (Nummer als Info). | extern (T5) | Neues Lesefeld; Magento muss die Nummer mitsenden. | F-36 |
| W-15 | Verkaufsbezirk anhand der PLZ vorschlagen, nur zugehörige Sales Representatives anzeigen. Mapping existiert in Typo, in SAP unbekannt; Alternative: Mapping-Tabelle auf BTP, von Admins gepflegt, nicht alle Länder. | Prüfung (S1), offen (F6, F7) | Empfehlung: Tabelle in HANA, Pflege mit `MonitorAdmin` in der Pflege-App aus B-06. | F-37 |
| W-16 | Bereinigte Anzeige (nur sinnvolle Felder); bessere Übersetzungen der Optionen. | offen (F13, F14) | Felder aus den Feldgruppen nehmen; Schritttexte. | F-38 |
| W-17 | „Erneut bearbeiten“ nach Anlage: Kunden lassen sich in SAP nicht löschen; ZO-Rolle und Webshop-Attribut 4 sollen entfernt werden, falls möglich, mit Hinweis. | Prüfung (S2, S3), offen (F15) | RESET bekommt einen S/4-Aufruf (nur nach Status 999); sonst Hinweis „manuell bereinigen“. | B-09 |
| W-18 | Ablehnung: Notification an Magento, Magento setzt eine Auftragssperre; „Erneut bearbeiten“ hebt sie auf. Kein Muss. Keine Benachrichtigung des Kunden bei Ablehnung. | extern (T1, T2) | Neuer Notification-Typ; heutiges Verhalten bei `RejectCusomterSet` prüfen. | B-10 |
| W-19 | Doppelte Lieferadresse (zweimal in Magento, einmal in SAP; ohne GP-Nummer wird die Bestellung nicht übertragen): Magento führt per Notification zusammen oder löscht. Lieferadressen bei „Erneut bearbeiten“ evtl. löschbar, Magento muss es erfahren. | extern (T3), Prüfung (S2, S4), offen (F10) | Notification-Erweiterung; Zuordnung am Auftraggeber entfernbar, GP selbst nicht. | B-11 |
| W-20 | Automatischer Abgleich von Neukunden über den Company-Namen (strittig, Ziel ca. 90 %). | Prüfung, offen (F11) | Machbar als **Vorschlag**, nicht als automatische Verknüpfung: exakte USt-IdNr., dann normalisierter Name + PLZ + Land über die Suche der Geschäftspartner-API. Keine unscharfe Suche (bräuchte GP-Daten in HANA, mit E-15 entfallen). | B-12 |
| W-21 | Doppelte Company-Registrierung: Fehlermeldung beim Verknüpfen, in SAP als Sub-User anlegen, Magento löscht das Duplikat; offen, was mit hinterlegten Bestellungen passiert. | offen (F3), extern (T4) | Heute Rückfrage (412 `CONFIRM_REQUIRED`), kein harter Fehler. | B-13 |

## 2. Nicht Teil des Monitors

| Thema | Einordnung |
|---|---|
| Übersicht aller nicht nach SAP übertragenen Magento-Bestellungen je Verkaufsorganisation (statt E-Mail-Abgleich) | Der Monitor hält keine Bestelldaten. Richtiger Ort: Magento selbst oder die Auftragsstrecke der Integration Suite (Monitoring der iFlows). Mit TechDivision klären (T6). |
| Admin-Wechsel (heute manuell in SAP und Magento) | SAP-Thema, wird separat besprochen; Automatisierung per Notification denkbar. |
| Sub-User-Prozess | Wird separat besprochen. |

## 3. Rückfragen an HYDAC (Fachbereich)

| Nr. | Frage | Betrifft |
|---|---|---|
| F1 | Soll „In Klärung“ in allen offenen Status möglich sein (auch nach „Zuordnung geändert“ und „Umgewandelt in Neukunde“)? Gibt es ein „Klärung beenden“, oder endet die Klärung erst mit dem nächsten Schritt? | F-27 (umgesetzt mit Annahme: 000, 110, 120, 130) |
| F2 | Zweite Rolle „nur Anlegen und Verknüpfen“: welche Schritte genau? Ohne Ablehnen, Manuell erledigt, Klärung, Erneut bearbeiten, Daten ändern? Sieht sie nicht freigegebene Vorgänge? | F-34 |
| F3 | „Zuordnung ändern ohne Hinweismeldung“: Entfällt auch die Rückfrage, wenn der Debitor schon einer anderen Magento-Company zugeordnet ist – oder wird daraus ein harter Fehler (doppelte Company-Registrierung)? | W-05, B-13 |
| F4 | „Info Release“: Ist die Spalte „Freigabegrund“ in der Liste gemeint, die Gruppe Freigabe im Detail (Verfahren, Grund, Limit, freigegeben von/am) oder beides? | F-32 |
| F5 | Kommentar bei „Manuell erledigt“: Pflicht oder optional? Für alle Prozessarten? | F-28 (umgesetzt mit Annahme: optional, alle) |
| F6 | Sales Representative: welches SAP-Feld (Verkäufergruppe, Partnerrolle, Personalnummer)? Der heutige Monitor hat das Feld nicht. | F-37 |
| F7 | PLZ-Mapping: Granularität (PLZ-Bereiche oder Präfixe, je Land oder VKORG), wer liefert den Export aus Typo, welche Länder dürfen pflegen, ist der Vorschlag überschreibbar? | F-37 |
| F8 | Ablehnen für Lieferadressen und Ansprechpartner-Vorgänge (`CR_WE`, `CR_AP`): heute nicht angeboten – gewünscht? | Customizing `ProcessSteps` |
| F9 | Lieferadressen „Duplicate“: Auswahl nur aus den Warenempfängern des Auftraggebers? Was gilt als Treffer (PLZ + Straße, Name)? Wie heißt der Status danach? | F-33 |
| F10 | Lieferadressen „Erneut bearbeiten“: Soll die Zuordnung in SAP entfernt werden, auch wenn mit der Adresse schon bestellt wurde? | B-11 |
| F11 | Abgleich Neukunden: Reicht ein Vorschlag (USt-IdNr., dann Name + PLZ) statt automatischer Verknüpfung? Worauf beziehen sich die 90 %? | B-12 |
| F12 | Bezeichnungen zu IDs: welche Felder, und woher kommen die Werte je System (EU/US/AU) – Export aus dem Customizing? | F-31 |
| F13 | Bereinigte Anzeige: Liste der Felder, die entfallen (Miro-Bereich). | F-38 |
| F14 | Gewünschte Texte der Optionen (DE/EN). Status „Initial“ → „Neukunde“: Status 000 gilt auch für Bestandskunden und Ansprechpartner – ist die Prozessart oder der Status gemeint? | F-35, F-38 |
| F15 | „Erneut bearbeiten“ mit SAP-Bereinigung: Genügt ein Hinweis „manuell in SAP bereinigen“, falls die Standard-API ZO-Rolle bzw. Attribut 4 nicht entfernen kann? | B-09 |

## 4. Rückfragen an TechDivision (über Podesky)

| Nr. | Frage | Betrifft |
|---|---|---|
| T1 | Was macht Magento heute bei `RejectCusomterSet` – geht eine Mail an den Kunden? (Eine Kundenbenachrichtigung ist nicht gewünscht.) | B-10 |
| T2 | Auftragssperre bei Ablehnung und Aufheben bei „Erneut bearbeiten“: neuer Notification-Typ, Payload? | B-10 |
| T3 | Doppelte Lieferadresse: Notification zum Zusammenführen/Löschen, adressgenaue Ablehnung (R-05), Entfernen einer Lieferadresse nach „Erneut bearbeiten“. | B-11, F-33 |
| T4 | Doppelte Company-Registrierung: Was passiert mit den hinterlegten Bestellungen, wenn Magento das Duplikat löscht? | B-13 |
| T5 | Kann der Eingang die Bestellnummer mitliefern? | F-36 |
| T6 | Übersicht nicht übertragener Bestellungen: in Magento selbst möglich? | §2 |

## 5. SAP-Prüfungen (purplecat)

Ergebnisse werden hier eingetragen. Die Erwartungen sind Annahmen und im System zu bestätigen.

| Nr. | Prüfung | Vorgehen | Erwartung | Ergebnis |
|---|---|---|---|---|
| S1 | PLZ → Verkaufsbezirk / Sales Representative in SAP (Zeitrahmen 30 Minuten, sonst melden) | Tabellen mit `BZIRK` und `PSTLZ`/`REGIO` (`DD03L`), Z-Tabellen, Regionalstruktur/Transportzonen, `ZEC_CUST_DEFAULT`; Sales Rep: Partnerrolle in `KNVP` oder Verkäufergruppe (`TVGRT`) | Kein Standard-Mapping; Tabelle auf BTP (W-15) | offen |
| S2 | Löschbarkeit angelegter Kunden, Rollen, Zuordnungen | `$metadata` von `API_BUSINESS_PARTNER` (Q4H, AU): `sap:deletable` für `A_CustSalesPartnerFunc`, `A_BusinessPartnerRole`, `A_BusinessPartnerAddress` | GP/Debitor nicht löschbar, nur Löschvormerkung/Sperre; Partnerrollen-Zuordnung je nach Release entfernbar | offen |
| S3 | Webshop-Attribut 4 | Welches Feld (`KNVK-PARH4` am Ansprechpartner oder `KNA1-KATR4`)? In der API enthalten (`A_BPContactToFuncAndDept`)? | **Risiko:** Ist `PARH4` nicht in der Standard-API, kann auch AP_MODIFY die Webshop-Rolle nicht schreiben ([10](10_s4_schnittstelle.md) §3.1) | offen |
| S4 | Modell der Lieferadresse | Eigener Debitor + Partnerrolle am Auftraggeber ([01](01_fachkonzept.md) §6.4) oder zusätzliche Adresse am GP („BP-Zusatzelemente“)? | Eigener Debitor | offen |
