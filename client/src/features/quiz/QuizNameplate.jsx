import { API_URL } from "../../api.js";
import "./quiz-shop.css";
export function QuizNameplate({ plate, children, className = "", as: Tag = "span", fullFrame = false, ...props }) {
  return <Tag {...props} className={`quiz-nameplate ${plate ? "quiz-nameplate-equipped" : ""} ${fullFrame ? "quiz-nameplate-full" : ""} ${className}`} style={plate ? { "--quiz-plate-color": plate.color, "--quiz-plate-accent": plate.accent } : undefined}>
    {plate?.mediaId && <img className="quiz-nameplate-art" src={`${API_URL}/api/media/${encodeURIComponent(plate.mediaId)}`} alt="" onError={event => { event.currentTarget.hidden = true; }}/>}{fullFrame ? children : <span className="quiz-nameplate-content">{children}</span>}
  </Tag>;
}
