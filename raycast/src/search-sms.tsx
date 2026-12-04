import { Action, ActionPanel, Color, Icon, Keyboard, List, openExtensionPreferences } from "@raycast/api";
import { useFetch } from "@raycast/utils";
import { useState } from "react";
import { Message, MessagesResponse, toError } from "./lib/client";
import { apiHeaders, apiUrl, consoleUrl } from "./lib/preferences";
import { formatRelative } from "./lib/output";

export default function Command() {
  const [showingDetail, setShowingDetail] = useState(false);
  const { data, isLoading, error, revalidate } = useFetch<MessagesResponse>(
    apiUrl("/api/v1/messages", { limit: 100 }),
    {
      headers: apiHeaders(),
      keepPreviousData: true,
      parseResponse: async (response) => {
        if (!response.ok) throw await toError(response);
        return (await response.json()) as MessagesResponse;
      },
      failureToastOptions: { title: "Could not load messages" },
    },
  );

  const messages = data?.messages ?? [];

  return (
    <List isLoading={isLoading} isShowingDetail={showingDetail} searchBarPlaceholder="Search by sender, code, or text">
      {error && !data ? (
        <List.EmptyView
          icon={Icon.Warning}
          title="Could not load messages"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
              <Action.OpenInBrowser title="Open API Keys Page" url={consoleUrl()} />
              <Action title="Reload" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      ) : (
        <List.EmptyView
          icon={Icon.Message}
          title="No messages yet"
          description="Messages synced from your phone will show up here."
        />
      )}
      {data?.quota_notice ? (
        <List.Section title="Notice">
          <List.Item icon={{ source: Icon.Warning, tintColor: Color.Orange }} title={data.quota_notice} />
        </List.Section>
      ) : null}
      <List.Section title="Recent Messages" subtitle={messages.length ? String(messages.length) : undefined}>
        {messages.map((message) => (
          <MessageItem
            key={message.message_id}
            message={message}
            showingDetail={showingDetail}
            onToggleDetail={() => setShowingDetail((value) => !value)}
            onReload={revalidate}
          />
        ))}
      </List.Section>
    </List>
  );
}

function MessageItem(props: {
  message: Message;
  showingDetail: boolean;
  onToggleDetail: () => void;
  onReload: () => void;
}) {
  const { message, showingDetail } = props;
  const received = new Date(message.received_at);

  const accessories: List.Item.Accessory[] = showingDetail
    ? []
    : [
        ...(message.code ? [{ tag: { value: message.code, color: Color.Green } }] : []),
        { text: formatRelative(message.received_at), tooltip: received.toLocaleString() },
      ];

  return (
    <List.Item
      icon={message.code ? { source: Icon.Key, tintColor: Color.Green } : Icon.Message}
      title={message.sender}
      subtitle={showingDetail ? undefined : message.body.replace(/\s+/g, " ")}
      keywords={[message.body, message.code ?? "", message.device ?? ""].filter(Boolean)}
      accessories={accessories}
      detail={
        <List.Item.Detail
          markdown={message.body.replace(/\n/g, "  \n")}
          metadata={
            <List.Item.Detail.Metadata>
              <List.Item.Detail.Metadata.Label title="From" text={message.sender} />
              {message.code ? (
                <List.Item.Detail.Metadata.TagList title="Code">
                  <List.Item.Detail.Metadata.TagList.Item text={message.code} color={Color.Green} />
                </List.Item.Detail.Metadata.TagList>
              ) : null}
              <List.Item.Detail.Metadata.Label title="Received" text={received.toLocaleString()} />
              {message.device ? <List.Item.Detail.Metadata.Label title="Device" text={message.device} /> : null}
              {message.sim ? <List.Item.Detail.Metadata.Label title="SIM" text={message.sim} /> : null}
            </List.Item.Detail.Metadata>
          }
        />
      }
      actions={
        <ActionPanel>
          <ActionPanel.Section>
            {message.code ? <Action.CopyToClipboard title="Copy Code" content={message.code} concealed /> : null}
            <Action.CopyToClipboard title="Copy Message" content={message.body} />
            <Action.CopyToClipboard
              title="Copy Sender"
              content={message.sender}
              shortcut={Keyboard.Shortcut.Common.Copy}
            />
            {message.code ? <Action.Paste title="Paste Code" content={message.code} /> : null}
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action
              title={showingDetail ? "Hide Details" : "Show Details"}
              icon={Icon.Sidebar}
              shortcut={{ macOS: { modifiers: ["cmd"], key: "d" }, Windows: { modifiers: ["ctrl"], key: "d" } }}
              onAction={props.onToggleDetail}
            />
            <Action
              title="Reload"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={props.onReload}
            />
          </ActionPanel.Section>
        </ActionPanel>
      }
    />
  );
}
