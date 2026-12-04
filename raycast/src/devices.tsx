import { Action, ActionPanel, Icon, Keyboard, List } from "@raycast/api";
import { useFetch } from "@raycast/utils";
import { DevicesResponse, toError } from "./lib/client";
import { apiHeaders, apiUrl } from "./lib/preferences";
import { formatRelative } from "./lib/output";

export default function Command() {
  const { data, isLoading, revalidate } = useFetch<DevicesResponse>(apiUrl("/api/v1/devices"), {
    headers: apiHeaders(),
    parseResponse: async (response) => {
      if (!response.ok) throw await toError(response);
      return (await response.json()) as DevicesResponse;
    },
    failureToastOptions: { title: "Could not load devices" },
  });

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Filter devices">
      <List.EmptyView
        icon={Icon.Mobile}
        title="No devices yet"
        description="Install MirrorSMS on your phone and sign in to start syncing."
        actions={
          <ActionPanel>
            <Action.OpenInBrowser title="Open MirrorSMS" url="https://mirrorsms.com" />
          </ActionPanel>
        }
      />
      {(data?.devices ?? []).map((device) => (
        <List.Item
          key={device.id}
          icon={Icon.Mobile}
          title={device.name}
          subtitle={device.platform === "ios" ? "iPhone" : device.platform === "android" ? "Android" : device.platform}
          accessories={[
            { text: `${device.message_count} messages`, icon: Icon.Message },
            {
              text: device.last_seen_at ? `Seen ${formatRelative(device.last_seen_at)}` : "Never synced",
              tooltip: device.last_seen_at ? new Date(device.last_seen_at).toLocaleString() : undefined,
            },
          ]}
          actions={
            <ActionPanel>
              <Action.CopyToClipboard title="Copy Device Name" content={device.name} />
              <Action
                title="Reload"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={revalidate}
              />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}
