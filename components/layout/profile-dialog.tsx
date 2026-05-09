"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { updateProfile, changePassword } from "@/app/actions/auth";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface ProfileDialogProps {
  user: { id: string; email: string; name: string | null };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileDialog({ user, open, onOpenChange }: ProfileDialogProps) {
  const t = useTranslations("profile");
  const tCommon = useTranslations("common");
  const [name, setName] = useState(user.name || "");
  const [isSavingName, setIsSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const handleSaveName = async () => {
    if (!name.trim()) return;
    setIsSavingName(true);
    try {
      const formData = new FormData();
      formData.append("name", name);
      const result = await updateProfile(formData);
      if (result.success) {
        toast.success(t("nameUpdated"));
        onOpenChange(false);
        window.location.reload();
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error(tCommon("loading"));
    } finally {
      setIsSavingName(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) return;
    setIsSavingPassword(true);
    try {
      const formData = new FormData();
      formData.append("currentPassword", currentPassword);
      formData.append("newPassword", newPassword);
      const result = await changePassword(formData);
      if (result.success) {
        toast.success(t("passwordUpdated"));
        setCurrentPassword("");
        setNewPassword("");
        onOpenChange(false);
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error(tCommon("loading"));
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="name" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="name">{t("nameTab")}</TabsTrigger>
            <TabsTrigger value="password">{t("passwordTab")}</TabsTrigger>
          </TabsList>

          <TabsContent value="name" className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input id="email" value={user.email} disabled className="h-9" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">{t("name")}</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("namePlaceholder")}
                className="h-9"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {tCommon("cancel")}
              </Button>
              <Button onClick={handleSaveName} disabled={isSavingName || !name.trim()}>
                {isSavingName && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="password" className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">{t("currentPassword")}</Label>
              <Input
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={t("currentPasswordPlaceholder")}
                className="h-9"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">{t("newPassword")}</Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t("newPasswordPlaceholder")}
                minLength={6}
                className="h-9"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {tCommon("cancel")}
              </Button>
              <Button
                onClick={handleChangePassword}
                disabled={isSavingPassword || !currentPassword || newPassword.length < 6}
              >
                {isSavingPassword && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {t("changePassword")}
              </Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
