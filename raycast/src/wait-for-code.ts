import { getPreferenceValues, showHUD, showToast, Toast } from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { getClient } from "./lib/preferences";
import { deliverCode } from "./lib/output";

export default async function Command() {
  const { waitMinutes, pasteAfterCopy } = getPreferenceValues<Preferences.WaitForCode>();
  const minutes = Number.parseInt(waitMinutes || "3", 10) || 3;
  const controller = new AbortController();

  const toast = await showToast({
    style: Toast.Style.Animated,
    title: "Waiting for a verification code…",
    message: `Up to ${minutes} min`,
    primaryAction: {
      title: "Stop Waiting",
      onAction: (t) => {
        controller.abort();
        t.hide();
      },
    },
  });

  try {
    const result = await getClient().waitForCode(minutes * 60, controller.signal);
    if (controller.signal.aborted) return;
    if (!result) {
      toast.style = Toast.Style.Failure;
      toast.title = "No code arrived";
      toast.message = `Waited ${minutes} min`;
      toast.primaryAction = undefined;
      return;
    }
    if (result.locked || !result.message?.code) {
      toast.style = Toast.Style.Failure;
      toast.title = "A code arrived but is locked";
      toast.message = result.quota_notice ?? "Today's quota is used up";
      toast.primaryAction = undefined;
      return;
    }
    await toast.hide();
    await deliverCode(result.message, pasteAfterCopy);
  } catch (error) {
    if (controller.signal.aborted) {
      await showHUD("Stopped waiting");
      return;
    }
    await toast.hide();
    await showFailureToast(error, { title: "Could not wait for a code" });
  }
}
