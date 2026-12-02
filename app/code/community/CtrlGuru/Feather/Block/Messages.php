<?php

declare(strict_types=1);

/**
 * Messages with screen reader roles: errors and warnings as role="alert", the rest as
 * role="status". The class names are Tailwind classes, so this file is part of the css sources.
 */
class CtrlGuru_Feather_Block_Messages extends Mage_Core_Block_Messages
{
    protected const STYLES = [
        Mage_Core_Model_Message::ERROR => ['alert', 'border-red-700 bg-red-50 text-red-900'],
        Mage_Core_Model_Message::WARNING => ['alert', 'border-amber-700 bg-amber-50 text-amber-950'],
        Mage_Core_Model_Message::NOTICE => ['status', 'border-sky-700 bg-sky-50 text-sky-950'],
        Mage_Core_Model_Message::SUCCESS => ['status', 'border-green-700 bg-green-50 text-green-950'],
    ];

    public function getGroupedHtml()
    {
        $html = '';
        foreach (self::STYLES as $type => [$role, $classes]) {
            $messages = $this->getMessages($type);
            if (!$messages) {
                continue;
            }
            $html .= '<div role="' . $role . '" class="mb-4 border-l-4 px-4 py-3 ' . $classes . '"><ul class="space-y-1">';
            foreach ($messages as $message) {
                $html .= '<li>' . $this->_renderMessageText($message) . '</li>';
            }
            $html .= '</ul></div>';
        }

        $this->_messages = $this->getMessageCollection()->clear();
        return $html;
    }

    public function getHtml($type = null)
    {
        return $this->getGroupedHtml();
    }
}
