import { sl } from "@/messages/sl";

type Msg = (typeof sl.channel.messages)[number];

/** One message of #dev-marketing. With `task` it carries both arms; without, the "next version" label. */
export function ChannelMessage({ msg, task, later = true }: { msg: Msg; task?: number; later?: boolean }) {
  return (
    <article className="chan__msg">
      <span className="chan__av" aria-hidden="true">{msg.who[0]}</span>
      <p className="chan__who"><b>{msg.who}</b><span>{msg.role}</span><time>{msg.at}</time></p>
      <p className="chan__text">{msg.text}</p>
      {task ? (
        <div className="chan__acts">
          <a className="btn btn--secondary btn--sm" href={`/kanal/${task}?arm=hand`} data-tour={`task${task}-hand`}>{sl.arms.byHand}</a>
          <a className="btn btn--primary btn--sm" href={`/kanal/${task}?arm=fence`} data-tour={`task${task}-fence`}>{sl.arms.take}</a>
        </div>
      ) : later ? (
        <p className="chan__later">{sl.channel.later}</p>
      ) : null}
    </article>
  );
}

export function ChannelBar() {
  return <div className="chan__bar" aria-hidden="true"><b>{sl.channel.name}</b></div>;
}
