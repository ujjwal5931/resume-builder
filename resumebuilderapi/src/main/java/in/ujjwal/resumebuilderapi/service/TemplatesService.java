package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.repository.UserRepository;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class TemplatesService {

    private final UserRepository userRepository;

    public List<String> getAllowedTemplates(User user) {
        if (isPremium(user)) {
            return AppConstants.ALL_TEMPLATES;
        }
        return AppConstants.BASIC_TEMPLATES;
    }

    public Map<String, Object> getTemplates(User user) {
        String plan = currentPlan(user);
        Map<String, Object> result = new HashMap<>();
        result.put("availableTemplates", getAllowedTemplates(user));
        result.put("allTemplates", AppConstants.ALL_TEMPLATES);
        result.put("subscriptionPlan", plan);
        result.put("isPremium", AppConstants.PLAN_PREMIUM.equals(plan));
        return result;
    }

    public boolean isPremium(User user) {
        return AppConstants.PLAN_PREMIUM.equals(currentPlan(user));
    }

    private String currentPlan(User user) {
        // Fresh read, because the plan can change right after a payment
        return userRepository.findById(user.getId())
                .map(User::getSubscriptionPlan)
                .orElse(AppConstants.PLAN_BASIC);
    }
}
