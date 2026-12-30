import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { SettingRow } from "@/components/profile/SettingRow";
import ResponsiveSelect from "@/components/ResponsiveSelect";
import { useConfirm } from "@/components/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { connectUrl, disconnectWhatsApp, maskPhone, setAlertChannel, setWhatsAppLink, useWhatsAppLink } from "@/lib/whatsappLink";
import { rich, t } from "@/i18n";

// Profile settings: connect or disconnect WhatsApp, and choose where borrow requests and
// due dates arrive. Emails link here (/profile#alerts).
export default function WhatsAppRows() {
  const { user, updateUser } = useAuth();
  const confirm = useConfirm();
  const link = useWhatsAppLink();
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(null);
  const [failed, setFailed] = useState(null); // { row, message }
  const box = useRef(null);
  const available = !!link?.available;

  useEffect(() => {
    if (available && window.location.hash === "#alerts") box.current?.scrollIntoView({ block: "center" });
  }, [available]);

  if (!available) return null;
  const linked = link.status === "linked";
  const errorIn = (row) => (failed?.row === row ? failed.message : null);

  const disconnect = async () => {
    const sure = await confirm({ title: t("Disconnect WhatsApp?"), description: t("Dewey won't know it's you until you connect again."), confirmText: t("Disconnect") });
    if (!sure) return;
    setBusy(true);
    setFailed(null);
    try {
      await disconnectWhatsApp();
      // The server also clears the number from the profile
      if (user.phone_number === link.phone) updateUser({ phone_number: null, phone_type: "regular" });
      setWhatsAppLink({ ...link, status: "none", phone: null });
    } catch (e) {
      setFailed({ row: "connection", message: e.message });
    } finally {
      setBusy(false);
    }
  };

  const chooseChannel = async (next) => {
    if (next === link.channel) return;
    setChoosing(next);
    setFailed(null);
    try {
      const { channel } = await setAlertChannel(next);
      setWhatsAppLink({ ...link, channel });
    } catch (e) {
      setFailed({ row: "alerts", message: e.message });
    } finally {
      setChoosing(null);
    }
  };

  const phone = [<span dir="ltr" className="font-medium text-foreground whitespace-nowrap" />];
  const note = !linked
    ? t("Connect your WhatsApp so books you text to Dewey go on this shelf, not a separate one.")
    : user.phone_number === link.phone
      ? rich("Connected to <0>{phone}</0>. Book owners see this number when you ask to borrow.", { phone: maskPhone(link.phone) }, phone)
      : rich("Connected to <0>{phone}</0>. Books you text to Dewey go on this shelf.", { phone: maskPhone(link.phone) }, phone);

  return (
    <div ref={box} id="alerts" className="divide-y divide-border">
      <SettingRow title={t("Dewey on WhatsApp")} note={note} error={errorIn("connection")}>
        {linked
          ? <Button variant="outline" size="sm" onClick={disconnect} disabled={busy}>{t("Disconnect")}</Button>
          : <Button asChild size="sm"><Link to={connectUrl("/profile")}>{t("Connect")}</Link></Button>}
      </SettingRow>
      {linked && (
        <SettingRow
          wide
          title={t("Borrow requests and due dates")}
          note={t("Some messages, like requests for more time and deposits, always come by email.")}
          error={errorIn("alerts")}
        >
          <ResponsiveSelect
            label={t("Borrow requests and due dates")}
            value={choosing || link.channel}
            onValueChange={chooseChannel}
            options={[
              { value: "both", label: t("WhatsApp and email") },
              { value: "whatsapp", label: t("WhatsApp only") },
              { value: "email", label: t("Email only") },
            ]}
            triggerClassName="w-full sm:w-auto gap-2 text-sm"
          />
        </SettingRow>
      )}
    </div>
  );
}
