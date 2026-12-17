import { useState } from "react";
import Reminders from "./Reminders";
import styles from "./messaging.module.css";
import Reviews from "./Reviews";
import AutomationTemplates from "./AutomationTemplates";
import Feedback from "./Feedback";

const renderComponent = (key: string) => {
  switch (key) {
    case "reminders":
      return <Reminders />;

    case "reviews":
      return <Reviews />;

    case "feedback":
      return <Feedback />;

    case "autmoation&templates":
      return <AutomationTemplates />;

    default:
      return null;
  }
};
const MessagingLayout = () => {
  const [activeTab, setActiveTab] = useState("reminders");
  const [tabs] = useState([
    { key: "reminders", label: "Reminders" },
    { key: "reviews", label: "Reviews" },
        { key: "feedback", label: "Feedback" },

    { key: "autmoation&templates", label: "Automation & Templates" },
  ]);

  const handleChangeTab = (key: string) => {
    setActiveTab(key);
  };
  return (
    <section className={styles.page}>
      <div className={styles.header + " " + "card"}>
        <div>
          <h3>Messaging</h3>
        </div>

        <div className={styles.tabs}>
          {tabs.map((tb) => (
            <button
              key={tb.key}
              type="button"
              onClick={() => handleChangeTab(tb.key)}
              className={`${styles.tab} ${
                activeTab === tb.key ? styles.activeTab : ""
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>
      </div>
      {renderComponent(activeTab)}
    </section>
  );
};

export default MessagingLayout;
